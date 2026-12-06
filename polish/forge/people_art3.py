"""people.json entries for the Dec 6 art round: FGDF-40 Phoebe (3 new photos, cartwheels + sparkles), FGDF-43 Grandma St (younger, slimmer, borscht summon),
FGDF-27 Esty (same face/hair, cute scrubs, ginormous syringe).  usage (from polish/forge): py people_art3.py phoebe|grandma_st|esty [...]"""
import json, sys
from pathlib import Path
CART = ("special: SUPER CUTE GRACEFUL GYMNASTICS CARTWHEEL toward the RIGHT, very feminine like a little ballerina gymnast: pointed toes, straight legs in an elegant arc, "
        "her long wavy hair flowing, EMPTY hands (no prop), little golden and pink twinkling SPARKLES falling off her; ")
SLIDE = ("special: GLAM SLIDE: she slides low along the ground toward the RIGHT, sitting low on one bent leg with the other leg stretched out forward, leaning back elegantly, "
         "holding the EXTRA-GINORMOUS SYRINGE out IN FRONT of her with both hands pointing to the RIGHT at waist height, her two braids flowing back behind her, little sparkles and speed streaks behind her; ")
E = {
 "phoebe": {
  "facts": ("a 7-year-old girl drawn to look EXACTLY like the girl in her photos: a sweet soft ROUND face with full rounded cheeks, a small chin, a small button nose, "
            "SMALL natural almond-shaped brown eyes with soft brows (NOT big anime eyes; the same small eye size as her sister's sprite), a gentle closed-lip or small toothy smile; "
            "LONG loose wavy hair worn DOWN past her shoulders, medium light-brown with lighter caramel-blonde sun-streaked lengths and ends, a soft middle part with wispy strands framing her face "
            "(NO ponytail, NO scrunchie, NO bangs); a 1990s cool-kid outfit: an oversized light-wash DENIM JACKET with the sleeves pushed up, over a bright colorful tee "
            "(teal with a pink-and-yellow zigzag print), light-wash denim jeans with rolled cuffs, white high-top sneakers"),
  "portrait": "polish/forge/_pipeline_chibi_runs/phoebe_v3/photo/refs3.png",
  "hair_ref": "polish/forge/_pipeline_chibi_runs/phoebe_v3/photo/studio.png",
  "sp_kind": "rush", "sp_strike": [3, 6],
  "sp_prop": "a trail of little golden and pink twinkling SPARKLES",
  "sp_poses": [
   "GUARD",
   "special: a cute curtsy: one foot crossed behind the other, both hands lifting the hem of her denim jacket a little, a sweet smile, two tiny pink sparkles beside her",
   "special: graceful ballet wind-up: up on tiptoe, one leg pointed out low behind her, both arms raised in a pretty arc over her head, a happy smile, tiny sparkles",
   CART + "cartwheel phase 1 of 4: tipping sideways to the right, both hands reaching down toward the ground line, legs rising in a V",
   CART + "cartwheel phase 2 of 4: upside down on both hands on the ground line, legs straight up in a wide V with pointed toes, hair hanging down",
   CART + "cartwheel phase 3 of 4: coming over, one hand still on the ground line, legs sweeping across in an arc",
   CART + "cartwheel phase 4 of 4: landing on the first foot, body rising, arms sweeping up, sparkles trailing",
   "special: elegant landing: a gymnast's finish pose, both feet together on the ground line, both arms raised up in a V, a big proud smile, a little burst of sparkles"],
 },
 "grandma_st": {
  "who": "the grandmother Grandma St (a youthful grandmother, looks about 50)",
  "facts": ("a youthful, pretty woman who looks about 50, drawn to look EXACTLY like her portrait photo: a soft oval face with gently rounded cheeks, warm brown eyes, "
            "arched dark brows, a small nose and a big warm friendly smile showing teeth, only the faintest smile lines; voluminous chin-to-shoulder-length wavy DARK CHOCOLATE-BROWN hair "
            "with soft side-swept bangs and full bouncy waves (NO grey, NO silver, NO white streaks anywhere, the whole head of hair is dark brown); "
            "a dusty-mauve V-neck knit cardigan with small buttons, dark grey slim trousers, brown low shoes; a SLIM, slender adult woman's figure "
            "(as slim as the other grandma in the style reference), clearly a grown woman, never a girl or teenager"),
  "style_ref": "polish/forge/_pipeline_chibi_runs/grandma_st_v4/kb_style.png",
  "style_ref_note": "is the approved chibi sprite of the OTHER grandmother (Grandma KB): draw Grandma St in EXACTLY this drawing style and with this SLIM, youthful build and proportions (same head size, same slim adult body, same face rendering and eye size); do NOT copy her face, hair or clothes: Grandma St's face, hair and clothes come ONLY from her portrait (Reference 3) and the identity facts.",
  "sp_kind": "rush", "sp_strike": [3, 6],
  "sp_prop": "a big wooden soup LADLE",
  "sp_poses": [
   "GUARD",
   "special: a big wooden soup LADLE appears in her front hand with a tiny sparkle; still in her fighting stance, a mischievous smile",
   "special: stirring: the LADLE held out in front of her, stirring a big circle in the air like stirring an invisible pot, a happy cook's grin, a little curl of steam",
   "special: the summon: the LADLE raised high over her head in her front hand like a magic wand, the other arm out wide, chin up, a big confident smile, tiny red and gold sparkles",
   "special: pointing the LADLE straight forward to the RIGHT at arm's length like a conductor, the other hand on her hip, a cheeky grin",
   "special: holding the pose: the LADLE pointed forward to the RIGHT, the other hand cupped beside her mouth as if calling dinner is ready, an open happy mouth",
   "special: proud: both hands on her hips, the LADLE tucked in her front fist, chin up, laughing with eyes closed",
   "special: a gracious little bow, one hand on her chest, the LADLE held at her side, a warm smile"],
 },
 "esty": {
  "facts": ("EXACTLY the same girl as her own approved sprite (Reference 4): the same face, the same eyes, the same smile and skin tone, and the same hair: long dark chocolate-brown hair "
            "parted in the middle and worn in TWO long braids over her shoulders; NEW OUTFIT: really cute, feminine medical SCRUBS: a soft blush-pink short-sleeved V-neck scrub top "
            "with a tiny white heart on the chest pocket, matching blush-pink scrub pants, a little white-and-pink stethoscope around her neck, white sneakers"),
  "style_ref": "polish/forge/_pipeline_chibi_runs/esty_v2/own_style.png",
  "style_ref_note": "is THIS character's own approved chibi sprite: copy her FACE and HAIR from it EXACTLY (the same face rendering, eye size and shape, smile, skin tone, hair colour, middle part and the two long braids, the same head-to-body proportions); change ONLY her clothes to the scrubs in the identity facts (no trench coat, no boots).",
  "sp_prop": ("an EXTRA-GINORMOUS, funny-looking cartoon doctor's SYRINGE about as long as she is tall: a fat clear barrel full of bubbly pink liquid with big measuring marks, "
              "a huge round cartoon plunger with a big white thumb ring, a short blunt rounded cartoon tip with one big sparkly pink drop on it; silly and cute, never scary"),
  "sp_poses": [
   "GUARD",
   "special: the PROP appears with a tiny sparkle, held up proudly in both hands like a prize (it is HUGE, almost too big for her), a confident glam smile; still in her fighting stance",
   "special: glam wind-up: a fabulous model pose, one hand on her hip, the other hugging the EXTRA-GINORMOUS SYRINGE upright beside her, a wink, braids swinging, tiny sparkles",
   SLIDE + "slide phase 1 of 3",
   SLIDE + "slide phase 2 of 3: braids flowing higher, more sparkles trailing",
   SLIDE + "slide phase 3 of 3 (the impact): the SYRINGE thrust furthest forward, a big sparkly pink drop and a sparkle-star burst at its blunt tip",
   "special: landing on ONE knee at the end of the slide: one knee down on the ground line, the other foot planted, the EXTRA-GINORMOUS SYRINGE held upright beside her taller than her head, a glam pose, braids settling",
   "special: standing up from the knee: rising elegantly back toward her guard, the giant SYRINGE resting on her shoulder, a satisfied smile"],
 },
}
p = Path("pipeline_chibi/people.json"); raw = p.read_bytes(); crlf = b"\r\n" in raw; d = json.loads(raw.decode("utf-8"))
for i in sys.argv[1:]:
    d[i].update(E[i])
    for k in [k for k, v in E[i].items() if v is None]: d[i].pop(k, None)
s = json.dumps(d, indent=1, ensure_ascii=False) + "\n"
if crlf: s = s.replace("\n", "\r\n")
p.write_bytes(s.encode("utf-8")); print("ok", sys.argv[1:])
