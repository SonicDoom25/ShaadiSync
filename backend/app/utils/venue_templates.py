"""Six selectable venue layout templates & architectural decor generator.

Inspired by:
- Reference Image 1 (Architectural Wedding Floor Plan: symmetrical hall, central
  medallion, gardens, water features, entrance gateway, lighting nodes)
- Reference Image 2 (Wedding Seating Arrangement Ideas: 6 layout templates)
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Tuple


def default_architectural_decor(template_id: str = "classic_rounds") -> Dict[str, Any]:
    """Return architectural venue decor elements (medallion, gardens, fountains, lighting, paths)."""
    return {
        "template_id": template_id,
        "min_aisle_width_cm": 150,
        "accessibility_verified_by_planner": False,
        "central_medallion": {"enabled": True, "x": 590, "y": 415, "radius": 46, "label": "Floral Medallion"},
        "gardens": [
            {"id": "G-L1", "x": 100, "y": 140, "label": "Jasmine Garden"},
            {"id": "G-R1", "x": 1080, "y": 140, "label": "Jasmine Garden"},
            {"id": "G-L2", "x": 100, "y": 650, "label": "Rose Courtyard"},
            {"id": "G-R2", "x": 1080, "y": 650, "label": "Rose Courtyard"},
        ],
        "water_features": [
            {"id": "W-1", "x": 195, "y": 92, "radius": 24, "label": "Lotus Fountain"},
            {"id": "W-2", "x": 985, "y": 92, "radius": 24, "label": "Lotus Fountain"},
        ],
        "lighting_nodes": [
            {"x": 240, "y": 165}, {"x": 590, "y": 165}, {"x": 940, "y": 165},
            {"x": 240, "y": 665}, {"x": 590, "y": 665}, {"x": 940, "y": 665},
        ],
        "entrances": [
            {"id": "ENT-MAIN", "label": "Grand Entrance Gateway", "x": 590, "y": 775, "width": 220},
            {"id": "ENT-SIDE", "label": "Garden Side Entry", "x": 1005, "y": 775, "width": 150},
        ],
        "accessible_routes": [
            {"x1": 310, "y1": 125, "x2": 310, "y2": 745, "label": "West Accessible Aisle"},
            {"x1": 870, "y1": 125, "x2": 870, "y2": 745, "label": "East Accessible Aisle"},
        ],
    }


def _zone_for_y(y: float) -> str:
    if y <= 325:
        return "warm"
    if y >= 615:
        return "cold"
    return "regular"


def generate_template_layout(
    template_id: str,
    table_count: int = 42,
    seats_per_table: int = 10,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Generate tables + architectural decor for one of the 6 venue layout templates."""
    tables: List[Dict[str, Any]] = []
    decor = default_architectural_decor(template_id)

    def _add_table(
        idx: int,
        x: float,
        y: float,
        shape: str = "round",
        rotation: float = 0.0,
        width: float = 88.0,
        height: float = 44.0,
        is_accessible: bool = False,
        is_vip: bool = False,
        cap: int | None = None,
    ) -> None:
        t_cap = cap if cap is not None else seats_per_table
        zone = _zone_for_y(y)
        tables.append({
            "table_id": f"T{idx:02d}",
            "table_name": f"Table {idx}",
            "capacity": t_cap,
            "wheelchair_capacity": 2 if is_accessible else 0,
            "companion_capacity": 2 if is_accessible else 0,
            "zone": zone,
            "is_accessible": is_accessible,
            "position_x": round(x, 1),
            "position_y": round(y, 1),
            "shape": shape,
            "rotation": rotation,
            "width": width,
            "height": height,
            "is_vip": is_vip,
        })

    if template_id == "offset_wave":
        cols = 7
        rows = math.ceil(table_count / cols)
        for i in range(table_count):
            r = i // cols
            c = i % cols
            x_offset = 44 if r % 2 == 1 else 0
            x = 155 + c * 140 + x_offset
            y = 190 + r * 95 + (16 if c % 2 == 1 else -8)
            is_acc = c in (1, 5) and r < 5
            is_vip = r == 0 and c in (2, 3, 4)
            _add_table(i + 1, x, y, shape="round", is_accessible=is_acc, is_vip=is_vip)

    elif template_id == "serpentine":
        # Winding S-curve banquet tables + flanking round tables if count > 18
        curve_count = min(table_count, 24)
        for i in range(curve_count):
            t = i / max(1, curve_count - 1)
            y = 185 + t * 500
            x = 590 + 330 * math.sin(t * math.pi * 2.1)
            angle = math.degrees(math.atan2(500, 330 * math.pi * 2.1 * math.cos(t * math.pi * 2.1)))
            is_acc = i % 4 == 1
            is_vip = i < 3
            _add_table(
                i + 1,
                x,
                y,
                shape="rect",
                rotation=round(angle - 90, 1),
                width=82,
                height=40,
                is_accessible=is_acc,
                is_vip=is_vip,
            )
        # Additional outer round tables if 42 tables requested
        for i in range(curve_count, table_count):
            k = i - curve_count
            side_x = 145 if k % 2 == 0 else 1035
            row_y = 200 + (k // 2) * 58
            _add_table(i + 1, side_x, min(695, row_y), shape="round", is_accessible=(k % 4 < 2))

    elif template_id == "double_imperial":
        # Symmetrical long imperial columns flanking central medallion & aisle
        half = table_count // 2
        for i in range(table_count):
            col_group = 0 if i < half else 1
            idx_in_col = i if col_group == 0 else i - half
            sub_col = idx_in_col % 3
            row = idx_in_col // 3
            base_x = 195 if col_group == 0 else 735
            x = base_x + sub_col * 125
            y = 190 + row * 80
            is_acc = sub_col == 2 and row < 5
            is_vip = row == 0 and sub_col in (1, 2)
            _add_table(
                i + 1,
                x,
                min(700, y),
                shape="rect",
                rotation=0,
                width=94,
                height=42,
                is_accessible=is_acc,
                is_vip=is_vip,
            )

    elif template_id == "horseshoe":
        # U-shaped banquet arrangement framing the stage + inner round accents
        perim = min(table_count, 28)
        top_n = max(4, perim // 3)
        side_n = (perim - top_n) // 2
        idx = 1
        # Top bridge near stage
        for c in range(top_n):
            x = 220 + c * (740 / max(1, top_n - 1))
            _add_table(idx, x, 185, shape="rect", width=86, height=40, is_accessible=(c in (0, top_n - 1)), is_vip=True)
            idx += 1
        # Left & right arms
        for s in range(side_n):
            y = 265 + s * 52
            _add_table(idx, 200, min(695, y), shape="rect", rotation=90, width=78, height=40, is_accessible=(s % 3 == 1))
            idx += 1
            if idx <= table_count:
                _add_table(idx, 980, min(695, y), shape="rect", rotation=90, width=78, height=40, is_accessible=(s % 3 == 1))
                idx += 1
        # Inner courtyard rounds for remaining tables
        rem = table_count - (idx - 1)
        for k in range(rem):
            r = k // 4
            c = k % 4
            x = 345 + c * 165
            y = 310 + r * 105
            _add_table(idx, x, min(695, y), shape="round", is_accessible=(c in (0, 3)))
            idx += 1

    elif template_id == "mixed_rect_round":
        # Alternating rectangular royal tables and round banquet tables
        cols = 7
        for i in range(table_count):
            r = i // cols
            c = i % cols
            x = 160 + c * 145
            y = 190 + r * 92
            is_rect = (r + c) % 2 == 1
            is_acc = (r < 5 and c in (1, 5))
            is_vip = (r == 0 and c in (2, 3, 4))
            _add_table(
                i + 1,
                x,
                y,
                shape="rect" if is_rect else "round",
                width=92,
                height=44,
                is_accessible=is_acc,
                is_vip=is_vip,
            )

    else:
        # classic_rounds (default 7x6 grid with warm/regular/cold + 10 accessible)
        cols = 7
        for i in range(table_count):
            r = i // cols
            c = i % cols
            x = 160 + c * 145
            y = 190 + r * 92
            is_acc = (r < 5 and c in (1, 5))
            is_vip = (r == 0 and c in (2, 3, 4)) or (r == 1 and c == 3)
            _add_table(i + 1, x, y, shape="round", is_accessible=is_acc, is_vip=is_vip)

    # Guarantee at least 14 warm tables & 10 accessible tables for 400-guest compatibility
    warm_count = sum(1 for t in tables if t["zone"] == "warm")
    if warm_count < min(14, len(tables)):
        for t in sorted(tables, key=lambda tb: tb["position_y"]):
            if warm_count >= min(14, len(tables)):
                break
            if t["zone"] != "warm":
                t["zone"] = "warm"
                warm_count += 1

    acc_count = sum(1 for t in tables if t["is_accessible"])
    if acc_count < min(10, len(tables)):
        for t in tables:
            if acc_count >= min(10, len(tables)):
                break
            if not t["is_accessible"]:
                t["is_accessible"] = True
                t["wheelchair_capacity"] = 2
                t["companion_capacity"] = 2
                acc_count += 1

    return tables, decor
