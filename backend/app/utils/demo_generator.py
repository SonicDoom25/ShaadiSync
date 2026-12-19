"""Deterministic synthetic Indian wedding dataset generator for ShaadiSync.

Generates:
- 42 tables (420 total seats, 14 warm / 20 regular / 8 cold, 10 accessible tables with 20 wheelchair spots)
- 400 realistic Indian guests across 45 families (~60 seniors, 15 wheelchair users, mixed RSVPs)
- 20 conflicting guest pairs + family/VIP preferences
"""

from __future__ import annotations

import csv
import json
import random
from pathlib import Path
from typing import Any, Dict, List, Tuple

from ..solver.models import (
    AgeCategory,
    RSVPStatus,
    RuleType,
    SolverGuest,
    SolverRule,
    SolverTable,
    TableZone,
)

FAMILY_SURNAMES = [
    "Sharma", "Verma", "Kapoor", "Malhotra", "Gupta", "Mehta", "Agarwal", "Joshi",
    "Patel", "Desai", "Kulkarni", "Iyer", "Nair", "Reddy", "Rao", "Chatterjee",
    "Mukherjee", "Banerjee", "Sinha", "Mishra", "Tiwari", "Pandey", "Khanna", "Bhatia",
    "Sethi", "Chopra", "Bansal", "Goel", "Singhal", "Mittal", "Saxena", "Srivastava",
    "Rastogi", "Chauhan", "Rathore", "Thakur", "Menon", "Pillai", "Kaur", "Gill",
    "Sandhu", "Dhawan", "Ahuja", "Tandon", "Oberoi",
]

MALE_FIRST_NAMES = [
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Siddharth", "Rohan",
    "Vikram", "Rajesh", "Suresh", "Ramesh", "Mahesh", "Dinesh", "Harish", "Prakash",
    "Anil", "Sunil", "Ashok", "Karan", "Nikhil", "Gaurav", "Manish", "Pankaj",
    "Rahul", "Amit", "Sumit", "Dev", "Kabir", "Ishaan", "Pranav", "Varun",
    "Tarun", "Deepak", "Sanjay", "Ajay", "Vijay", "Mohan", "Gopal", "Krishna",
]

FEMALE_FIRST_NAMES = [
    "Aanya", "Diya", "Ananya", "Saanvi", "Priya", "Neha", "Pooja", "Kavita",
    "Sunita", "Anita", "Meena", "Geeta", "Seema", "Rekha", "Shobha", "Usha",
    "Lata", "Kamla", "Sarla", "Ritu", "Nisha", "Swati", "Shruti", "Pallavi",
    "Meera", "Radha", "Sita", "Nandini", "Divya", "Kriti", "Roshni", "Simran",
    "Harpreet", "Gurpreet", "Sneha", "Tanya", "Bhavna", "Archana", "Asha", "Maya",
]

SENIOR_TITLES_M = ["Dada", "Nana", "Tauji", "Chacha", "Mama", "Mausa"]
SENIOR_TITLES_F = ["Dadi", "Nani", "Taiji", "Bua", "Mami", "Mausi"]


def generate_demo_tables() -> List[Dict[str, Any]]:
    """Generate 42 tables (7 columns x 6 rows) with 10 seats each (420 total)."""
    tables: List[Dict[str, Any]] = []
    cols = 7
    rows = 6
    start_x = 160
    step_x = 145
    start_y = 190
    step_y = 95

    table_num = 1
    for r in range(rows):
        for c in range(cols):
            tid = f"T{table_num:02d}"
            # Rows 0-1 (near stage & heaters): WARM zone (14 tables)
            # Rows 2-4 (middle hall): REGULAR zone (21 tables? Wait: 14 warm, 20 regular, 8 cold = 42)
            # Let's make row 5 (7 tables) + (row 4 col 6) = 8 COLD tables near main & secondary entrances
            if r <= 1:
                zone = TableZone.WARM.value
            elif r == 5 or (r == 4 and c == 6):
                zone = TableZone.COLD.value
            else:
                zone = TableZone.REGULAR.value

            # VIP tables: top-center 4 tables right in front of the stage
            is_vip = (r == 0 and c in (2, 3, 4)) or (r == 1 and c == 3)

            # 10 accessible tables along wide central & side aisles (2 wheelchair seats each = 20)
            accessible_coords = {
                (0, 1), (0, 5), (1, 1), (1, 5),  # 4 warm accessible tables
                (2, 1), (2, 5), (3, 1), (3, 5),  # 4 regular accessible tables
                (4, 1), (4, 5),                  # 2 regular accessible tables
            }
            is_accessible = (r, c) in accessible_coords
            wc_cap = 2 if is_accessible else 0

            tables.append({
                "table_id": tid,
                "table_name": f"Table {table_num}",
                "capacity": 10,
                "wheelchair_capacity": wc_cap,
                "companion_capacity": wc_cap,
                "zone": zone,
                "is_accessible": is_accessible,
                "position_x": float(start_x + c * step_x),
                "position_y": float(start_y + r * step_y),
                "shape": "round",
                "rotation": 0.0,
                "width": 88.0,
                "height": 44.0,
                "is_vip": is_vip,
            })
            table_num += 1

    return tables


def generate_demo_guests(seed: int = 2026) -> List[Dict[str, Any]]:
    """Generate 400 realistic Indian guests across 45 families.

    Includes:
    - Exact 400 guests across 45 families (sizes 4..14)
    - 60 senior guests (32 mandatory warm, 28 preferred warm)
    - 15 wheelchair users
    - ~360 confirmed, ~24 pending (including Family F45 of 4 pending for Scenario D), ~16 declined
    """
    rng = random.Random(seed)

    # Family sizes summing to exactly 400 across 45 families
    # Average ~8.89 -> mix of sizes 4 to 13, with F45 explicitly size 4 (all pending for Scenario D)
    family_sizes = [
        10, 9, 8, 12, 7, 10, 9, 8, 11, 6,
        10, 9, 8, 12, 7, 10, 9, 8, 11, 7,
        9, 10, 8, 12, 8, 9, 10, 8, 11, 7,
        10, 9, 8, 11, 8, 9, 10, 7, 10, 8,
        9, 8, 8, 8, 4,
    ]
    assert len(family_sizes) == 45
    assert sum(family_sizes) == 400

    guests: List[Dict[str, Any]] = []
    guest_counter = 1
    seniors_assigned = 0
    wheelchair_assigned = 0

    for fam_idx, size in enumerate(family_sizes):
        fam_id = f"F{fam_idx + 1:02d}"
        surname = FAMILY_SURNAMES[fam_idx]
        fam_display = f"{surname} Family"
        side = "bride" if fam_idx < 23 else "groom"

        # RSVP assignment per family:
        # F45 (4 guests): all PENDING so Scenario D ("Confirm a pending family of four") works cleanly!
        # F41..F44: mixed pending/declined/confirmed
        # Remaining families: mostly confirmed, with occasional pending/declined
        for member_idx in range(size):
            gid = f"G{guest_counter:03d}"
            is_female = (member_idx % 2 == 1)
            first = (
                rng.choice(FEMALE_FIRST_NAMES)
                if is_female
                else rng.choice(MALE_FIRST_NAMES)
            )

            # Age category distribution: ~60 seniors, ~45 children, rest adults
            if member_idx < 2 and seniors_assigned < 60 and fam_idx < 36:
                age_cat = AgeCategory.SENIOR.value
                seniors_assigned += 1
                title = (
                    rng.choice(SENIOR_TITLES_F)
                    if is_female
                    else rng.choice(SENIOR_TITLES_M)
                )
                full_name = f"{first} {surname} ({title})"
            elif member_idx == size - 1 and size >= 7 and fam_idx % 2 == 0:
                age_cat = AgeCategory.CHILD.value
                full_name = f"{first} {surname}"
            else:
                age_cat = AgeCategory.ADULT.value
                full_name = f"{first} {surname}"

            # Special demo names for easy lookup & NLP assistant example
            if guest_counter == 1:
                full_name = "Kamla Sharma (Dadi)"
                age_cat = AgeCategory.SENIOR.value
            elif guest_counter == 2:
                full_name = "Rajesh Malhotra"
                age_cat = AgeCategory.ADULT.value
            elif guest_counter == 3:
                full_name = "Suresh Kapoor"
                age_cat = AgeCategory.ADULT.value

            # RSVP status
            if fam_id == "F45":
                rsvp = RSVPStatus.PENDING.value
            elif fam_idx in (41, 42) and member_idx < 2:
                rsvp = RSVPStatus.PENDING.value
            elif fam_idx in (37, 38, 39, 40) and member_idx >= size - 2:
                rsvp = RSVPStatus.PENDING.value
            elif fam_idx in (33, 34, 35, 36) and member_idx == size - 1:
                rsvp = RSVPStatus.DECLINED.value
            elif fam_idx in (25, 26, 27, 28, 29, 30, 31, 32) and member_idx == size - 1 and fam_idx % 2 == 0:
                rsvp = RSVPStatus.DECLINED.value
            elif fam_idx in (10, 12, 14, 16, 18, 20, 22, 24) and member_idx == size - 1:
                rsvp = RSVPStatus.DECLINED.value
            elif fam_idx in (5, 7, 9, 11, 13, 15, 17, 19) and member_idx == size - 1:
                rsvp = RSVPStatus.PENDING.value
            else:
                rsvp = RSVPStatus.CONFIRMED.value

            # Ensure Rajesh, Suresh, Dadi are confirmed
            if guest_counter in (1, 2, 3):
                rsvp = RSVPStatus.CONFIRMED.value

            # Wheelchair: 15 confirmed seniors/adults across distinct families
            wc = False
            if (
                wheelchair_assigned < 15
                and rsvp == RSVPStatus.CONFIRMED.value
                and member_idx == 0
                and fam_idx in (0, 2, 4, 6, 8, 11, 13, 15, 17, 19, 21, 24, 27, 30, 33)
            ):
                wc = True
                wheelchair_assigned += 1

            # Warm seating: mandatory for first 28 seniors, preferred for remaining seniors
            warm_req = False
            warm_pref = False
            if age_cat == AgeCategory.SENIOR.value:
                if seniors_assigned <= 28:
                    warm_req = True
                else:
                    warm_pref = True

            # Preferred zone: VIP families F01-F04 near stage
            pref_zone = None
            if fam_idx < 4:
                pref_zone = "near_stage"
            elif warm_req or warm_pref:
                pref_zone = "warm"

            notes = ""
            if wc:
                notes = "Requires step-free aisle access"
            elif warm_req:
                notes = "Sensitive to winter draughts — mandatory warm zone"
            elif fam_id == "F45":
                notes = "Pending confirmation (family of 4)"

            guests.append({
                "guest_id": gid,
                "full_name": full_name,
                "family_id": fam_id,
                "family_name": fam_display,
                "wedding_side": side,
                "age_category": age_cat,
                "rsvp_status": rsvp,
                "wheelchair_required": wc,
                "warm_seating_required": warm_req,
                "warm_seating_preferred": warm_pref,
                "preferred_zone": pref_zone,
                "notes": notes,
                "phone_number": f"9800000{guest_counter:03d}",
                "invitation_code": f"SH-{gid}",
                "party_limit": size if member_idx == 0 else 1,
                "companion_of_guest_id": None,
            })
            guest_counter += 1

    return guests


def generate_demo_constraints(guests: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Generate 20 conflicting guest pairs + VIP stage preference rules."""
    confirmed = [g for g in guests if g["rsvp_status"] == RSVPStatus.CONFIRMED.value]
    rules: List[Dict[str, Any]] = []

    # Pair 1: Rajesh Malhotra (G002) & Suresh Kapoor (G003) — matches demo narrative
    rules.append({
        "rule_id": "R001",
        "rule_type": RuleType.KEEP_APART.value,
        "guest_ids": ["G002", "G003"],
        "family_id": None,
        "target_zone": None,
        "priority": 100,
        "is_mandatory": True,
        "description": "Keep Rajesh Malhotra and Suresh Kapoor at separate tables",
    })

    # 19 additional keep-apart pairs across distinct families
    used_pairs = {("G002", "G003")}
    rule_num = 2
    idx = 10
    while len(rules) < 20 and idx + 15 < len(confirmed):
        g1 = confirmed[idx]
        g2 = confirmed[idx + 12]
        if g1["family_id"] != g2["family_id"]:
            pair = tuple(sorted((g1["guest_id"], g2["guest_id"])))
            if pair not in used_pairs:
                used_pairs.add(pair)
                rules.append({
                    "rule_id": f"R{rule_num:03d}",
                    "rule_type": RuleType.KEEP_APART.value,
                    "guest_ids": [g1["guest_id"], g2["guest_id"]],
                    "family_id": None,
                    "target_zone": None,
                    "priority": 100,
                    "is_mandatory": True,
                    "description": f"Keep {g1['full_name']} and {g2['full_name']} at separate tables",
                })
                rule_num += 1
        idx += 13

    # Optional VIP near-stage preferences for immediate families (F01, F02)
    rules.append({
        "rule_id": f"R{rule_num:03d}",
        "rule_type": RuleType.PREFER_NEAR_STAGE.value,
        "guest_ids": [],
        "family_id": "F01",
        "target_zone": "near_stage",
        "priority": 90,
        "is_mandatory": False,
        "description": "Prefer tables near the stage for Sharma Family (Immediate Bride Family)",
    })
    rules.append({
        "rule_id": f"R{rule_num + 1:03d}",
        "rule_type": RuleType.PREFER_NEAR_STAGE.value,
        "guest_ids": [],
        "family_id": "F24",
        "target_zone": "near_stage",
        "priority": 90,
        "is_mandatory": False,
        "description": "Prefer tables near the stage for Bhatia Family (Immediate Groom Family)",
    })

    return rules


def to_solver_objects(
    guests: List[Dict[str, Any]],
    tables: List[Dict[str, Any]],
    rules: List[Dict[str, Any]],
) -> Tuple[List[SolverGuest], List[SolverTable], List[SolverRule]]:
    s_guests = [
        SolverGuest(
            guest_id=g["guest_id"],
            full_name=g["full_name"],
            family_id=g["family_id"],
            family_name=g["family_name"],
            age_category=AgeCategory(g["age_category"]),
            rsvp_status=RSVPStatus(g["rsvp_status"]),
            wheelchair_required=bool(g["wheelchair_required"]),
            warm_seating_required=bool(g["warm_seating_required"]),
            warm_seating_preferred=bool(g.get("warm_seating_preferred", False)),
            preferred_zone=g.get("preferred_zone"),
        )
        for g in guests
    ]
    s_tables = [
        SolverTable(
            table_id=t["table_id"],
            table_name=t["table_name"],
            capacity=int(t["capacity"]),
            wheelchair_capacity=int(t["wheelchair_capacity"]),
            zone=TableZone(t["zone"]),
            is_accessible=bool(t["is_accessible"]),
            position_x=float(t["position_x"]),
            position_y=float(t["position_y"]),
            is_vip=bool(t.get("is_vip", False)),
        )
        for t in tables
    ]
    s_rules = [
        SolverRule(
            rule_id=r["rule_id"],
            rule_type=RuleType(r["rule_type"]),
            guest_ids=list(r.get("guest_ids", [])),
            family_id=r.get("family_id"),
            target_zone=r.get("target_zone"),
            priority=int(r.get("priority", 50)),
            is_mandatory=bool(r.get("is_mandatory", False)),
        )
        for r in rules
    ]
    return s_guests, s_tables, s_rules


def export_demo_files(output_dir: Path) -> None:
    """Write demo-data/guests.csv, tables.json, and constraints.json."""
    output_dir.mkdir(parents=True, exist_ok=True)
    tables = generate_demo_tables()
    guests = generate_demo_guests()
    constraints = generate_demo_constraints(guests)

    csv_path = output_dir / "guests.csv"
    fieldnames = [
        "guest_id", "full_name", "family_id", "family_name", "wedding_side",
        "age_category", "rsvp_status", "wheelchair_required",
        "warm_seating_required", "warm_seating_preferred", "preferred_zone",
        "phone_number", "notes",
    ]
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(guests)

    (output_dir / "tables.json").write_text(json.dumps(tables, indent=2), encoding="utf-8")
    (output_dir / "constraints.json").write_text(
        json.dumps(constraints, indent=2), encoding="utf-8"
    )
