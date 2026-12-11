"""Sync bibliographic knowledge JSONs and referenced illustrations into app/runapp."""
from __future__ import annotations

import json
import shutil
from pathlib import Path


def main() -> None:
    app_dir = Path(__file__).resolve().parent.parent
    workspace_root = app_dir.parent.parent
    doc_running = workspace_root / "doc running"
    nutr_dir = workspace_root / "nutr"

    knowledge_out = app_dir / "src" / "data" / "knowledge"
    knowledge_out.mkdir(parents=True, exist_ok=True)

    json_sources = [
        doc_running / "data" / "planes.json",
        doc_running / "data" / "ejercicios_fuerza.json",
        doc_running / "data" / "ejercicios_movilidad.json",
        doc_running / "data" / "tecnica_y_rutina.json",
        doc_running / "data" / "planificacion_fuerza.json",
        doc_running / "data" / "lesiones.json",
        doc_running / "data" / "tipos_sesion.json",
        nutr_dir / "data" / "nutricion" / "timing_y_ciclado.json",
        nutr_dir / "data" / "nutricion" / "suplementos.json",
    ]

    for src in json_sources:
        if not src.exists():
            raise FileNotFoundError(f"Missing knowledge file: {src}")
        shutil.copy2(src, knowledge_out / src.name)
        print(f"Copied {src.name}")

    # Collect referenced illustrations from fuerza, movilidad, and lesiones
    ref_paths: set[str] = set()
    for fname in ["ejercicios_fuerza.json", "ejercicios_movilidad.json", "lesiones.json"]:
        items = json.loads((knowledge_out / fname).read_text(encoding="utf-8"))
        for item in items:
            for img in item.get("images", []):
                if isinstance(img, str) and img.startswith("assets/ilustraciones/"):
                    ref_paths.add(img)

    public_illus = app_dir / "public" / "ilustraciones"
    copied = 0
    missing: list[str] = []
    for rel in sorted(ref_paths):
        sub_rel = rel[len("assets/ilustraciones/") :]
        src_img = doc_running / rel
        if not src_img.exists():
            missing.append(rel)
            continue
        dst_img = public_illus / sub_rel
        dst_img.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_img, dst_img)
        copied += 1

    if missing:
        raise FileNotFoundError(f"Missing referenced illustrations: {missing}")

    total_kb = sum(p.stat().st_size for p in public_illus.rglob("*") if p.is_file()) / 1024
    print(f"Copied {copied} illustrations ({total_kb:.1f} KB total) -> {public_illus}")


if __name__ == "__main__":
    main()
