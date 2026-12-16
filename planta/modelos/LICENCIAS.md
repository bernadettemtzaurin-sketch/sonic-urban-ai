# Modelos de SONIC Planta

Todos se usan bajo la licencia Apache 2.0. Las versiones de esta carpeta están cuantizadas a 8 bits para que corran en el celular.

| Archivo | Origen | Licencia |
|---|---|---|
| `rfdetr-nano.onnx` | RF-DETR Nano, Roboflow (https://github.com/roboflow/rf-detr), exportado por onnx-community (https://huggingface.co/onnx-community/rfdetr_nano-ONNX) | Apache 2.0 |
| `epp-rfdetr-small.onnx` | PPE RF-DETR Small, Infra Intelligence (https://huggingface.co/infra-intelligence/ppe-rfdetr-small), ajustado a partir de RF-DETR Small de Roboflow | Apache 2.0 |
| `casco-clasificador.onnx` | Clasificador de casco del mismo modelo (DINOv2-small de Meta + SVM de Infra Intelligence) | Apache 2.0 |

Los datos con que se entrenó el modelo de seguridad tienen sus propios avisos de atribución, en `NOTICE` y `ATTRIBUTION.csv` del modelo original.
