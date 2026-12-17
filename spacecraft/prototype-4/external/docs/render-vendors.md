# Engine B: which image model makes our 3D stills photoreal

For PD. Written 10 Dec 2026, from each vendor's own pages read that day. The vendor, the account and the key are PD's calls; nothing has been signed up for or sent anywhere.

## Recommendation

**Google's Nano Banana 3 (`gemini-nano-banana-3`), through Vertex AI rather than the Gemini API.**

- **Cheapest of the vendors that don't train on API data:** about $0.036 a picture at 1K (1248 x 832 at 3:2).
- **A zero-retention path on Vertex:** switch the project's cache off and leave request logging off.
- **The only model that edits under a mask while "strongly preserving unmasked regions":** if a whole-frame relight moves a window or a sofa, we can lock them.
- **Nano Banana 2.1 is a fallback** at the same price with the same request.

Costs to accept:

- **No India region,** and the global endpoint gives no say in where a picture is processed.
- **No seed,** so the same still can come back a little different each time.
- **A SynthID watermark** in every picture (invisible).
- **A Google Cloud project and a service account:** this model takes no API key.

**Runner-up: OpenAI `gpt-image-2.6-sunburst`.** It does no training, and edits can be zero-retention once OpenAI approves it. But it costs 2 to 6 times more and can take up to two minutes. It is processed in the US only, and OpenAI lists composition control as a known limitation.

**Not recommended:**

- **FLUX 3.1 (Black Forest Labs):** cheapest, with the strictest mask lock. But its API terms licence our inputs and let it train on them, so it is usable only under an enterprise contract.
- **Stability's Control Structure:** keeps the structure strictly but does not claim to keep finishes and colours, and its model is from 2024.

## The four compared (about 1 to 1.5 MP out)

| Vendor | Model | Per picture | Speed | Keeps the layout | Retention and training | Where processed |
|---|---|---|---|---|---|---|
| Google (Vertex AI) | gemini-nano-banana-3 | ~$0.036 at 1K; ~$0.052 at 1.5 MP (bills at the 2K tier) | Not stated | Instruction edit; binary mask strongly keeps what is unmasked; up to 14 references; no seed | No training. Cache can be switched off; ask Google about abuse logging | Global endpoint only; region not chosen or known |
| Google (Gemini API) | same | same | Not stated | same | Paid tier not used to improve products; kept 55 days for abuse monitoring; no zero-retention found | May be cached in any country |
| OpenAI | gpt-image-2.6-sunburst | Tokens only; estimated $0.05 to $0.09 at medium, $0.18 to $0.22 at high, 1536 x 1024 (not confirmed) | "Complex prompts may take up to 2 minutes" | Mask is prompt-based ("may not follow its exact shape"); composition control a known limitation | No training by default; kept 30 days; zero retention for 2.6 edits once approved | US only for 2.6 |
| Black Forest Labs | FLUX 3.1 Image | $0.03 at 1K, $0.042 at 1.5K (half price until 17 Dec) | Not stated | Mask a strict pixel lock; keeps untouched areas | Terms grant a perpetual licence and allow training on inputs and outputs; opt-out by email | Global, EU or US |
| Stability | Stable Image Control: Structure | $0.05 flat | Not stated | Structure conditioning with a strength and a seed; colours and finishes not claimed | Training opt-out toggle; no retention period stated | US |

Speed from third parties, for older models only: Nano Banana 2 about 2 to 4 s at 1K; GPT Image 2 about 15 s simple, 40 to 60 s complex.

## What one room's view would cost on Engine B (estimate)

- **The picture:** about $0.036 (Vertex, 1K).
- **Claude, two calls (Opus 5.5):** the instructions read our still and the room's pieces (about 2,500 tokens in, 400 out, about $0.02), and the check reads both pictures (about 4,700 in, 200 out, about $0.025).
- **A refused picture is tried once more:** a second picture and check, about $0.06 more.
- **So about $0.08 a room, up to about $0.14 with a retry.** A living space in two parts is two pictures.
- These are estimates from list prices. Measured on the mock (10 Dec 2026, Avalon Park D1, Opus 5.5 at $4 / $20 per million tokens): a bedroom's two calls came to 8,145 tokens in and 509 out, about $0.043; the living space, two parts, 15,036 in and 1,011 out, about $0.080. So Claude's part is about $0.04 a picture, and with Vertex's picture about $0.08 a room, as estimated.

## Not confirmed on the vendors' pages

- OpenAI's per-picture price for 2.6, and what an input image costs in tokens.
- How many megapixels each FLUX 3.1 tier means.
- Whether Google bills thinking tokens on top for image models.
- The REST form of Vertex's inline image request and answer: the documented examples use `gs://` files. `server/providers/vertex.mjs` sends the picture inline and reads `inlineData` back, both as Google's SDK examples show.
- Google's retention period for abuse logging on Vertex.
- Edit speed, for every vendor.
- Stability's underlying model, and whether it keeps colours.
- Whether BFL's email opt-out stops training on API data.

## Switching it on (PD's steps; Claude does none of them)

1. Create a Google Cloud project with Vertex AI on, and a service account that may call it.
2. Switch the project's cache off (`cacheConfig` with `disableCache: true`) and keep request logging off. Ask Google's account team about abuse logging.
3. Save the service account's JSON key as `~/.protos/spacecraft-render-vertex.json` (outside the repo, readable by this user only).
4. Start v4 for visitors with `SC4X_IMAGE_PROVIDER=vertex SC4X_RENDER_ENGINE=ai`.

With the key there, the outbound guard (`server/egress.mjs`) lets the server reach `aiplatform.googleapis.com` and the key's token host, as well as Claude's API. Without the key it reaches neither, and Engine B uses the mock. The provider has been written against the published API but never run.

## Sources (read 10 Dec 2026)

Google
- https://aistudio.google.com/docs/pricing
- https://cloud.google.com/vertex-ai/generative-ai/pricing
- https://docs.cloud.google.com/gemini/platform/models/gemini/nano-banana-3
- https://docs.cloud.google.com/gemini/platform/models/guides/gemini-nano-banana-3
- https://docs.cloud.google.com/gemini/platform/models/capabilities/mask-edit-images
- https://docs.cloud.google.com/gemini/platform/models/gemini/3-1-flash-image
- https://docs.cloud.google.com/vertex-ai/generative-ai/docs/learn/locations
- https://docs.cloud.google.com/vertex-ai/generative-ai/docs/vertex-ai-zero-data-retention
- https://aistudio.google.com/docs/terms
- https://aistudio.google.com/docs/usage-policies
- https://aistudio.google.com/docs/image-generation

OpenAI
- https://developers.openai.com/api/docs/pricing
- https://developers.openai.com/api/docs/guides/image-generation
- https://developers.openai.com/api/reference/resources/images/methods/edit
- https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst
- https://developers.openai.com/api/docs/guides/your-data
- https://developers.openai.com/api/docs/guides/data-residency

Black Forest Labs
- https://bfl.ai/pricing
- https://docs.bfl.ml/api-reference/utility/generate-an-image-with-flux-3-1.md
- https://docs.bfl.ml/flux_3_1/flux31_image_edit.md
- https://docs.bfl.ml/api_integration/integration_guidelines.md
- https://bfl.ai/legal/flux-api-service-terms
- https://bfl.ai/legal/privacy-policy

Stability
- https://docs.stability.ai/pricing
- https://docs.stability.ai/api-reference/control/structure.md
- https://docs.stability.ai/faq.md
- https://stability.ai/privacypolicy
