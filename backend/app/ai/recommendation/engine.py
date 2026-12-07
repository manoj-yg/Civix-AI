import time
import logging
from typing import Dict, Any, Optional, List
from app.ai.recommendation.llm_provider import get_llm_provider, LLMProvider

logger = logging.getLogger("civix_backend")


ASSET_ACTION_TEMPLATES = {
    "ROAD": {
        "CRITICAL": "Emergency road dispatch for full-depth pothole excavation, tack coat priming, and hot-mix asphalt compaction ({defects}).",
        "HIGH": "Schedule bituminous patch repair and surface milling overlay for {defects}.",
        "MEDIUM": "Perform crack sealing with polymer-modified bitumen and preventive slurry seal for {defects}.",
        "LOW": "Road surface within acceptable tolerance; monitor during routine quarterly inspection.",
    },
    "BRIDGE": {
        "CRITICAL": "URGENT structural engineering inspection & lane load restriction; remediate {defects} with epoxy mortar, rebar passivation, and anti-corrosion treatment.",
        "HIGH": "Dispatch bridge maintenance crew for hydro-milling, spall patching, and corrosion inhibitor coating on {defects}.",
        "MEDIUM": "Apply penetrating concrete sealer and protective anti-carbonation coating over {defects}.",
        "LOW": "Bridge deck/substructure stable; log baseline measurements for next biennial structural audit.",
    },
    "FLYOVER": {
        "CRITICAL": "Immediate elevated corridor safety barricade and structural repair of {defects} using polymer mastic and expansion-joint sealing.",
        "HIGH": "Schedule nighttime flyover deck maintenance for structural concrete patching and rust remediation ({defects}).",
        "MEDIUM": "Conduct localized surface sealing and drainage weep-hole clearance around {defects}.",
        "LOW": "Flyover structure within operational limits; schedule standard periodic monitoring.",
    },
    "STREETLIGHT": {
        "CRITICAL": "Immediate electrical isolation and hydraulic crane dispatch to stabilize/replace {defects} and eliminate fall or shock hazard.",
        "HIGH": "Dispatch municipal electrical crew within 7 days to repair luminaire/pole structural integrity ({defects}).",
        "MEDIUM": "Schedule preventive lamp housing service, base-plate rust treatment, and wiring check ({defects}).",
        "LOW": "Streetlight assembly operational; verify photometric output during next night patrol.",
    },
    "FOOTPATH": {
        "CRITICAL": "Immediate pedestrian safety cordon and footpath reconstruction/obstruction removal for {defects}.",
        "HIGH": "Dispatch civil crew to compact sub-base, relay M30 interlocking paver blocks, and level {defects}.",
        "MEDIUM": "Reset displaced tiles, seal joint cracks, and clear minor walkway hazards ({defects}).",
        "LOW": "Pedestrian walkway serviceable; monitor during routine ward inspection.",
    },
}


class RecommendationService:
    """
    Unified Asset-Aware AI Recommendation Engine.
    Synthesizes multi-asset vision detections, U-Net pixel segmentation, XGBoost risk score,
    and LSTM degradation RUL forecast with GIS location context to produce actionable civil
    engineering maintenance plans.
    """

    def __init__(self, llm_provider: Optional[LLMProvider] = None):
        self.llm_provider = llm_provider or get_llm_provider()

    def generate_recommendation(
        self,
        yolo_results: Dict[str, Any],
        unet_results: Optional[Dict[str, Any]] = None,
        xgboost_results: Optional[Dict[str, Any]] = None,
        lstm_results: Optional[Dict[str, Any]] = None,
        gis_context: Optional[Dict[str, Any]] = None,
        asset_history: Optional[List[Dict[str, Any]]] = None,
        maintenance_history: Optional[List[Dict[str, Any]]] = None,
        infrastructure_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        start_time = time.perf_counter()

        detections = yolo_results.get("detections", [])
        total_defects = len(detections)
        defect_classes = list(dict.fromkeys([d.get("class_name") for d in detections if d.get("class_name")]))
        defects_str = ", ".join(defect_classes) if defect_classes else "surface distress"

        asset = str(
            infrastructure_type
            or yolo_results.get("infrastructure_type")
            or (xgboost_results or {}).get("details", {}).get("infrastructure_type")
            or "ROAD"
        ).upper()

        severity_level = (xgboost_results or {}).get("severity_level", "LOW")
        risk_score = float((xgboost_results or {}).get("risk_score", 0.0))

        deterioration_prob = float((lstm_results or {}).get("deterioration_probability", 0.0))
        predicted_timeframe = (lstm_results or {}).get("estimated_maintenance_window", "30-90 days")
        days_to_critical = (lstm_results or {}).get("estimated_days_to_critical")

        damaged_area = float((unet_results or {}).get("damaged_area", 0.0))
        location_desc = (gis_context or {}).get("address", (gis_context or {}).get("description", "Unknown Location"))
        ward = (gis_context or {}).get("ward", "N/A")

        priority = severity_level
        templates = ASSET_ACTION_TEMPLATES.get(asset, ASSET_ACTION_TEMPLATES["ROAD"])
        action = templates.get(severity_level, templates["LOW"]).format(defects=defects_str)

        rul_note = f" (est. {days_to_critical} days to critical threshold)" if days_to_critical else ""

        if severity_level == "CRITICAL":
            reason = (
                f"Critical {asset.lower()} risk ({risk_score:.1f}/100) with {damaged_area:.3f} m² segmented damage "
                f"and {int(deterioration_prob * 100)}% escalation risk{rul_note} at {location_desc}."
            )
            suggested_timeframe = "Within 48 hours"
        elif severity_level == "HIGH":
            reason = (
                f"Elevated {asset.lower()} risk ({risk_score:.1f}/100), {total_defects} detected defect(s) "
                f"({damaged_area:.3f} m²), and {int(deterioration_prob * 100)}% deterioration probability{rul_note}."
            )
            suggested_timeframe = "Within 7 to 14 days"
        elif severity_level == "MEDIUM":
            reason = (
                f"Moderate {asset.lower()} wear ({total_defects} defect(s), risk {risk_score:.1f}/100); "
                f"LSTM forecasts window of {predicted_timeframe}."
            )
            suggested_timeframe = "Within 30 days"
        else:
            reason = f"Low {asset.lower()} risk ({risk_score:.1f}/100) within acceptable municipal safety thresholds."
            suggested_timeframe = "Next regular cycle (90 days)"

        rag_prompt = (
            f"Asset Type: {asset} | Location: {location_desc} (Ward: {ward})\n"
            f"Defects Detected: {defects_str} (Total: {total_defects})\n"
            f"Segmented Damaged Area: {damaged_area} m²\n"
            f"XGBoost Risk Score: {risk_score}/100 ({severity_level})\n"
            f"LSTM Maintenance Window: {predicted_timeframe}{rul_note}\n"
            f"Synthesize an engineering recommendation summary."
        )

        try:
            llm_summary = self.llm_provider.generate(
                prompt=rag_prompt,
                system_message="You are an expert civil engineer synthesizing infrastructure inspection recommendations.",
            )
        except Exception as e:
            logger.warning(f"LLM provider prompt failed ({e}), using engineering reason summary.")
            llm_summary = reason

        elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

        return {
            "infrastructure_type": asset,
            "recommended_action": action,
            "priority": priority,
            "reason": reason,
            "suggested_timeframe": suggested_timeframe,
            "llm_analysis": llm_summary,
            "inference_time_ms": elapsed_ms,
        }
