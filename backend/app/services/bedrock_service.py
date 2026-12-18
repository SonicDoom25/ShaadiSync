"""Optional Amazon Bedrock natural-language rule assistant (disabled by default)."""

from __future__ import annotations

import json
import re
from typing import Any, Dict, List

import boto3

from ..config import Settings
from ..schemas.seating import NLPRuleProposal


def parse_natural_language_rules(
    instruction: str,
    guests: List[Dict[str, Any]],
    settings: Settings,
) -> Dict[str, Any]:
    """Convert natural-language seating requests into structured rule proposals for review.

    Never publishes or modifies seating assignments directly.
    Disabled by default unless BEDROCK_ENABLED=true.
    """
    if not settings.bedrock_enabled:
        return {
            "enabled": False,
            "message": (
                "Amazon Bedrock AI Assistant is disabled by default (BEDROCK_ENABLED=false). "
                "Enable it with valid AWS Bedrock credentials or add rules manually in Rules & Preferences."
            ),
            "proposals": [],
        }

    guest_directory = [
        {
            "guest_id": g["guest_id"],
            "full_name": g["full_name"],
            "family_id": g["family_id"],
            "family_name": g["family_name"],
        }
        for g in guests[:450]
    ]

    system_prompt = (
        "You are a wedding seating rule parser for ShaadiSync. "
        "Convert the planner's natural language request into a JSON array of rule proposals. "
        "Each object MUST have: rule_type (keep_apart|keep_together|prefer_near_stage|prefer_zone), "
        "guest_ids (array of matching IDs), guest_names (array), family_id (nullable), family_name (nullable), "
        "target_zone (warm|regular|cold|near_stage|vip|null), is_mandatory (boolean), "
        "priority (0-100), description (string), confidence_note (string). "
        "Respond ONLY with valid JSON array."
    )
    user_prompt = (
        f"Planner instruction:\n{instruction}\n\n"
        f"Guest directory JSON:\n{json.dumps(guest_directory)}"
    )

    client = boto3.client("bedrock-runtime", region_name=settings.aws_region)
    resp = client.invoke_model(
        modelId=settings.bedrock_model_id,
        body=json.dumps({
            "anthropic_version": "bedrock-2023-05-31",
            "max_tokens": 1200,
            "temperature": 0.1,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
        }),
    )
    raw = json.loads(resp["body"].read())
    text = raw["content"][0]["text"]
    match = re.search(r"\[.*\]", text, re.DOTALL)
    parsed = json.loads(match.group(0) if match else text)
    proposals = [NLPRuleProposal(**item).model_dump() for item in parsed]
    return {
        "enabled": True,
        "message": "Review and confirm these proposed rules before saving.",
        "proposals": proposals,
    }
