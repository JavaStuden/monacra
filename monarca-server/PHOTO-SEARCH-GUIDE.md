# Photo search (以图搜款)

`POST /api/v1/photo-search` (multipart `image`, `gender`, `limit`, optional `crop`).

## How it works

- **Model:** [Marqo FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP) (Apache-2.0), a SigLIP model trained on fashion, int8 ONNX (~94 MB), run on the server CPU with ONNX Runtime (`OnnxPhotoEmbedder`).
- **Index:** every photo of every product, not only the cover, is turned into a 768-number vector. Vectors are saved next to the image cache as `<image>.vec`, so a restart does not recompute them. Covers are indexed first, then the other photos. The background job runs every 2 minutes and only processes new or changed photos.
- **Query:** the customer's photo is compared in three views: as taken, padded to a square, and the centre 70%. With `crop`, only the region the customer marked is used. A product's rank comes from the most similar of its photos. When scores tie, the best seller comes first.
- **Fallback:** until the model is downloaded and at least 60% of the matching covers have vectors, the old colour matcher answers, so search never stops working.

## Benchmark on the live catalogue (2026-12-30)

300 women's clothing products, searched with a *different* photo of 50 of them (their 3rd photo), looking for the product itself:

| Method | Correct product first | In top 5 |
| --- | --- | --- |
| Old colour matcher (12×12 colours + histogram) | 16 / 50 (32%) | 19 / 50 (38%) |
| CLIP ViT-B/32 | 28 / 50 (56%) | 42 / 50 (84%) |
| **Marqo FashionSigLIP (this change)** | **48 / 50 (96%)** | **48 / 50 (96%)** |

## Deploying

1. Build and deploy the JAR as usual. The new dependency `com.microsoft.onnxruntime:onnxruntime` ships its native library for Linux x64.
2. On first start the server downloads `model.onnx` and `preprocessor_config.json` into `./data/photo-search-model/`. The server needs outbound HTTPS to `huggingface.co`. Without it, copy the two files into that folder by hand.
3. Indexing then runs in the background (estimated 0.1–0.3 s per photo with 2 threads; not yet measured on the production server). Covers are done first and search switches to the model as soon as they are. All photos (about 40k) take one to a few hours once; after that only new photos are processed.
4. Memory: about 3 KB per photo (about 120 MB for 40k photos). Give the JVM `-Xmx1g` or more.

Settings (environment variables):

| Variable | Default |
| --- | --- |
| `MONARCA_PHOTO_MODEL_ENABLED` | `true` (`false` = colour matcher only) |
| `MONARCA_PHOTO_MODEL_DIR` | `./data/photo-search-model` |
| `MONARCA_PHOTO_MODEL_URL` | Marqo FashionSigLIP int8 ONNX on Hugging Face |
| `MONARCA_PHOTO_MODEL_PREPROCESSOR_URL` | its `preprocessor_config.json` |
| `MONARCA_PHOTO_MODEL_THREADS` | `2` |

Changing the model changes its id, so old vectors are ignored and rebuilt automatically.

## App: marking the item (optional, recommended)

To let the customer draw a box around the garment, as Pinduoduo does, send the box as fractions of the photo:

```
crop=x,y,width,height      e.g. crop=0.10,0.25,0.60,0.55
```

A malformed or tiny box is ignored and the whole photo is used.
