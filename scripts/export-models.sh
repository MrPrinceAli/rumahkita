#!/usr/bin/env bash
# Ekspor model Ultralytics YOLO26 (nano) ke ONNX untuk deteksi CCTV di browser.
#   bash scripts/export-models.sh
# Hasil: public/models/yolo26n.onnx (objek, 80 kelas COCO) dan
#        public/models/yolo26n-pose.onnx (orang + 17 titik tubuh).
# Lingkungan Python dibuat terpisah di .venv-yolo/ (tidak ikut git), jadi
# sistem tidak tersentuh. Butuh internet sekali untuk mengunduh torch,
# ultralytics, dan bobot model. Lisensi: Ultralytics YOLO = AGPL-3.0 (lihat README).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
VENV="$ROOT/.venv-yolo"
OUT="$ROOT/public/models"
WORK="$ROOT/.venv-yolo/work"

if [ ! -x "$VENV/bin/python" ]; then
  if command -v uv >/dev/null 2>&1; then
    uv venv --python 3.12 "$VENV"
  else
    python3 -m venv "$VENV"
  fi
fi
if command -v uv >/dev/null 2>&1; then
  uv pip install --python "$VENV/bin/python" "ultralytics>=8.4,<9" onnx onnxslim
else
  "$VENV/bin/python" -m pip install --upgrade pip
  "$VENV/bin/python" -m pip install "ultralytics>=8.4,<9" onnx onnxslim
fi

mkdir -p "$OUT" "$WORK"
cd "$WORK"
"$VENV/bin/python" - "$OUT" <<'PY'
import shutil, sys
from pathlib import Path
from ultralytics import YOLO
out = Path(sys.argv[1])
for name in ("yolo26n", "yolo26n-pose"):
    f = YOLO(name + ".pt").export(format="onnx", imgsz=640, simplify=True)
    shutil.copy(f, out / (name + ".onnx"))
    print("tersimpan:", out / (name + ".onnx"))
PY
ls -la "$OUT"
