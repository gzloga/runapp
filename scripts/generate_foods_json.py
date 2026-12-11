"""Parse composicion_nutricional_alimentos.xlsx using Python stdlib into app/src/data/foods.json."""
from __future__ import annotations

import json
import math
import re
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFD", text)
    ascii_text = "".join(c for c in norm if unicodedata.category(c) != "Mn")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_text.lower()).strip("-")
    return slug or "alimento"


def parse_num(raw: str | None, decimals: int = 1) -> float:
    if raw is None:
        return 0.0
    s = raw.strip().replace(",", ".")
    if not s or s.lower() in {"tr", "-", "nd", "n/d", "na"}:
        return 0.0
    try:
        val = float(s)
        return round(val, decimals) if math.isfinite(val) else 0.0
    except ValueError:
        return 0.0


def main() -> None:
    app_dir = Path(__file__).resolve().parent.parent
    candidates = [
        app_dir.parent / "composicion_nutricional_alimentos.xlsx",
        app_dir.parent.parent / "composicion_nutricional_alimentos.xlsx",
    ]
    xlsx_path = next((p for p in candidates if p.exists()), candidates[0])
    out_path = app_dir / "src" / "data" / "foods.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(xlsx_path) as zf:
        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            ss_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in ss_root.findall("m:si", NS):
                parts = [t.text or "" for t in si.findall(".//m:t", NS)]
                shared_strings.append("".join(parts))

        root = ET.fromstring(zf.read("xl/worksheets/sheet1.xml"))

    by_food: dict[str, dict[str, tuple[float, float]]] = {}
    for row in root.findall(".//m:row", NS)[1:]:
        cells = row.findall("m:c", NS)
        vals: list[str] = []
        for cell in cells:
            cell_type = cell.attrib.get("t", "")
            t_node = cell.find(".//m:t", NS)
            v_node = cell.find("m:v", NS)
            if t_node is not None:
                vals.append(t_node.text or "")
            elif v_node is not None and v_node.text is not None:
                if cell_type == "s":
                    idx = int(v_node.text)
                    vals.append(shared_strings[idx] if 0 <= idx < len(shared_strings) else "")
                else:
                    vals.append(v_node.text)
            else:
                vals.append("")

        if len(vals) < 4:
            continue
        food_name = vals[0].strip()
        nutrient = vals[1].strip()
        if not food_name or food_name.isdigit() or not nutrient:
            continue

        per_100 = parse_num(vals[2], 2)
        per_serving = parse_num(vals[3], 2)
        by_food.setdefault(food_name, {})[nutrient] = (per_100, per_serving)

    used_ids: set[str] = set()
    foods: list[dict[str, object]] = []

    for name in sorted(by_food.keys(), key=lambda x: x.lower()):
        nutrients = by_food[name]
        kcal_100, kcal_serv = nutrients.get("Energía (Kcal)", (0.0, 0.0))
        prot_100, _ = nutrients.get("Proteínas (g)", (0.0, 0.0))
        carbs_100, _ = nutrients.get("Hidratos de carbono (g)", (0.0, 0.0))
        fat_100, _ = nutrients.get("Lípidos totales (g)", (0.0, 0.0))
        fiber_100, _ = nutrients.get("Fibra (g)", (0.0, 0.0))
        water_100, water_serv = nutrients.get("Agua (g)", (0.0, 0.0))

        micros = {
            "iron": round(nutrients.get("Hierro (mg)", (0.0, 0.0))[0], 2),
            "calcium": round(nutrients.get("Calcio (mg)", (0.0, 0.0))[0], 1),
            "magnesium": round(nutrients.get("Magnesio (mg)", (0.0, 0.0))[0], 1),
            "zinc": round(nutrients.get("Zinc (mg)", (0.0, 0.0))[0], 2),
            "sodium": round(nutrients.get("Sodio (mg)", (0.0, 0.0))[0], 1),
            "potassium": round(nutrients.get("Potasio (mg)", (0.0, 0.0))[0], 1),
            "vitC": round(nutrients.get("Vitamina C (mg)", (0.0, 0.0))[0], 1),
            "vitD": round(nutrients.get("Vitamina D (μg)", (0.0, 0.0))[0], 2),
        }

        if kcal_100 > 0 and kcal_serv > 0:
            serving_g = round((kcal_serv / kcal_100) * 100)
        elif water_100 > 0 and water_serv > 0:
            serving_g = round((water_serv / water_100) * 100)
        else:
            serving_g = 100
        serving_g = max(5, min(500, serving_g))

        base_id = slugify(name)
        unique_id = base_id
        suffix = 2
        while unique_id in used_ids:
            unique_id = f"{base_id}-{suffix}"
            suffix += 1
        used_ids.add(unique_id)

        foods.append(
            {
                "id": unique_id,
                "name": name,
                "kcal": round(kcal_100, 1),
                "protein": round(prot_100, 1),
                "carbs": round(carbs_100, 1),
                "fat": round(fat_100, 1),
                "fiber": round(fiber_100, 1),
                "water": round(water_100, 1),
                "servingG": serving_g,
                "micros": micros,
            }
        )

    out_path.write_text(json.dumps(foods, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generated {len(foods)} foods -> {out_path}")


if __name__ == "__main__":
    main()
