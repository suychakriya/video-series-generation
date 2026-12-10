import Anthropic from '@anthropic-ai/sdk';
import { Theme } from './themes';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export interface Scene {
  scene_number: number;
  narration: string; // the exact story text spoken while this scene's image is shown
  khmer_narration?: string; // Khmer translation of the narration
  description: string;
  keywords: string[];
  show_character: boolean; // true = character is the main subject; false = focus on environment/object
  show_entity?: boolean; // true = the ghost/entity/monster is visually present in this scene
  show_second_character?: boolean; // true = a second person (supervisor, stranger, etc.) is visually present alongside the protagonist
  secondary_character_description?: string; // physical description of that second person, only set when show_second_character is true
}

export interface StoryPart {
  part: number;
  title: string;
  content: string;
  hook: string;
  opening_hook: string;
  thumbnail_title: string;
  scenes: Scene[];
  facebook_caption: string;
  youtube_title: string;
  youtube_description_hook: string;
  khmer_title?: string; // Khmer translation of the story title
  khmer_hook?: string; // Khmer translation of the hook
  khmer_facebook_caption?: string; // Khmer Facebook caption
}

export interface FullStory {
  story_id: string;
  overall_title: string;
  character_description: string;
  entity_description?: string; // ghost/monster/supernatural entity visual description (optional)
  style_prompt: string;
  image_seed: number;
  parts: StoryPart[];
}

async function retryWithBackoff<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === maxRetries - 1) throw err;
      const delay = Math.pow(2, i + 1) * 1000;
      console.log(`  Retry ${i + 1}/${maxRetries} in ${delay / 1000}s...`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw new Error('Max retries exceeded');
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function generateFullStory(
  theme: Theme,
  storyId: string,
  recentTitles: string[] = []
): Promise<FullStory> {
  console.log(`\n📖 Generating full story for theme: ${theme.name}`);

  const storyDirective = theme.storyInstructions
    ? theme.storyInstructions
    : `Generate a complete original fictional 4-part story for the theme: "${theme.name}"`;

  // Build variation blocks
  let seedBlock = '';
  if (theme.storySeeds) {
    const setting = pickRandom(theme.storySeeds.settings);
    const protagonist = pickRandom(theme.storySeeds.protagonistTypes);
    const premise = pickRandom(theme.storySeeds.premises);
    console.log(`  Seed — Setting: ${setting.slice(0, 60)}...`);
    console.log(`  Seed — Protagonist: ${protagonist.slice(0, 60)}...`);
    console.log(`  Seed — Premise: ${premise.slice(0, 60)}...`);
    seedBlock = `
STORY VARIATION DIRECTIVE — you MUST build this story around ALL THREE of these specifics:
- Setting: ${setting}
- Protagonist: ${protagonist}
- Core premise: ${premise}

Do not substitute or ignore any of these. The setting, protagonist background, and core premise must be the foundation of the story from the very first sentence.`;
  }

  const avoidBlock =
    recentTitles.length > 0
      ? `\nRECENTLY GENERATED STORIES FOR THIS THEME — do NOT write a story similar to any of these:
${recentTitles.map((t) => `- "${t}"`).join('\n')}
`
      : '';

  const prompt = `You are a master storyteller for "Untold Lores", a viral social media channel.

${storyDirective}
${seedBlock}
${avoidBlock}
Theme: "${theme.name}"

Style: ${theme.stylePrompt}
Voice tone: ${theme.voiceTone}
Cliffhanger style: ${theme.cliffhangerStyle}

Example openings for inspiration (don't copy directly):
${theme.exampleOpenings.map((e, i) => `${i + 1}. ${e}`).join('\n')}

SUSPENSE & PLOT TWIST REQUIREMENTS (apply to every theme):
- The story must be built on suspense. Every part must make the viewer desperate to know what happens next.
  Plant questions early that don't get answered until later — who is this person really? what is being hidden? what does this mean?
- Each part must contain at least one genuine plot twist or revelation that recontextualizes something the viewer thought they understood.
  The best twists feel inevitable in hindsight — the clues were always there.
- Use the "false floor" technique: give the viewer one explanation, let them settle into it, then pull it away.
- Suspense builds from information gaps. Decide carefully what the viewer knows vs. what the character knows vs. what is hidden from both.
- The overall 4-part arc must have a major twist or revelation in Part 3 or Part 4 that reframes the entire story.
- Don't save all the pull to the very end of each part. Plant at least 2-3 small unresolved questions or
  unsettling details in the middle of every part too, so the viewer feels pulled forward throughout, not
  only at the final line.

MYSTERY STRUCTURE — HIDDEN TRUTH BEHIND THE SURFACE (apply to every theme):
- Every story runs on two layers. The surface layer is what everyone in the story believes is happening —
  a haunting, a curse, a monster, a string of disappearances with no explanation. It must feel completely
  real and dangerous on its own; it is not a lie to the viewer, just an incomplete picture.
- Underneath, there is always a hidden truth caused by one specific person's choice — not random evil.
  Someone made a bargain, buried something, broke a promise, or is protecting a secret, and the
  "supernatural" surface the viewer first sees is a consequence, a cover, or a symptom of that choice.
- Populate the story with a small cast where each person holds one distinct piece of the puzzle. Adapt
  these roles to fit the theme and setting, but include something like all four:
  - An informant: frightened or sympathetic, knows the local history or the pattern of events, but not
    the full truth. Gives the protagonist context early, in Part 1.
  - A guarded figure with authority or standing: cold, evasive, clearly hiding something connected to the
    truth. Their behavior raises suspicion long before anything is confirmed.
  - A conflicted insider: someone close to the guarded figure or the threat who knows more than they say
    and eventually hands the protagonist one critical piece of hard evidence.
  - A wounded ally: someone who was hurt or failed by this before. If the protagonist earns their trust,
    this person gives the one method, object, or piece of knowledge that can actually stop the threat.
- Seed physical clues, not just conversations — a found object, a written record, a repeating pattern in
  dates or events, a place that connects two people who are not supposed to be connected. Each clue must
  visibly exist so it can appear onscreen (a locket, a diary page, a torn note, a mark scratched into a
  wall), and each one should move the viewer's understanding forward by one step.
- Never state the hidden truth outright through narration or a clean exposition dump. It must be
  assembled — pieced together by the protagonist from clues and half-answers, at roughly the pace the
  viewer pieces it together too.
- What happens in the final part must be earned by what the protagonist actually gathered in the parts
  before it, not handed to them for free:
  - Full understanding of the truth AND the means to act on it → a real, hard-won victory that still
    costs something.
  - Saving the immediate victim without ever confronting the root cause → the threat survives underneath,
    unresolved, and the ending should leave the viewer uneasy that it is not really over.
  - Confronting the threat without the truth or without any way to fight it → the protagonist loses,
    becomes the next warning, or barely survives at devastating cost.

PROSE CRAFT — WRITE FOR LISTENING, NOT READING (apply to every theme):
- This is narrated aloud over video, not read on a page. A listener can't re-read a confusing sentence or
  glance back at a paragraph break — every sentence must land clearly the first time, at conversation speed.
- Avoid ambiguous pronouns. The moment two characters share a scene — especially two of the same gender —
  do not lean on "he/him" alone to carry who is doing or saying something. Use the character's name or a
  clear descriptor often enough that a listener never has to guess who "he" refers to.
- Cut incidental facts that don't pay off later. A specific number, date, or count (floor counts, unit
  counts, years) only earns its place if the story later depends on it — otherwise it's noise the listener
  has to track for nothing. Keep only the details the mystery or twist actually needs.
- Avoid literary abstraction and rhetorical throat-clearing — sentences shaped like "the kind of place
  that..." or "the kind of quiet that...". Say the concrete, specific thing instead: what the listener would
  actually see, hear, or feel in that moment.
- Vary sentence rhythm on purpose. Don't stack more than 2-3 short flat sentences in a row — read aloud,
  that lands as monotone. Follow a run of short sentences with one longer sentence that carries momentum,
  then land the next beat short and sharp.
- CRITICAL — use SIMPLE vocabulary everywhere, in narration AND dialogue. Write at a level a 12-year-old
  or a non-native English speaker could follow easily on first listen, with no rereading. If a shorter,
  more common word says the same thing, always use it instead of a fancier one. Avoid words longer than
  3 syllables unless there is truly no simple everyday word for that exact meaning.
  Bad: "illuminate" → Good: "light up"
  Bad: "utilize" → Good: "use"
  Bad: "commence" → Good: "start"
  Bad: "residence" → Good: "house"
  Bad: "apprehensive" / "trepidation" → Good: "worried" / "scared"
  Bad: "malevolent" / "ominous" / "vertiginous" / "susurrus" / "gossamer" → never use words like these.
  Write the way someone would tell this story out loud to a friend late at night, not the way it would
  read in a novel or a legal document.

REQUIREMENTS:
- The main protagonist MUST be male. All stories are narrated by a male voice,
  so the lead character should be a man or boy. Supporting characters can be any gender.
- CRITICAL — the ENTIRE story ("content" for all 4 parts, plus hook and opening_hook) MUST be written
  in FIRST PERSON, from the protagonist's point of view ("I", "my", "me") — never third person ("he",
  "his", "the protagonist's name"). The viewer must feel like this is happening to them directly.
  Other characters (a guard, a stranger, an ally) are still referred to as "he"/"she"/"they" as usual —
  only the protagonist's own narration voice changes to "I".
  EXCEPTION: this does not apply to non-fiction/documentary themes that narrate real historical events
  about real named people (see theme-specific storyInstructions) — those stay in third-person
  documentary narration, since writing fabricated "I" statements for a real person would misrepresent them.
- Character names and backgrounds must be VARIED across stories — do NOT default to Chinese names.
  Draw from diverse cultures: Japanese, Korean, Southeast Asian, Middle Eastern, European, African,
  Latin American, etc. Match the name to the story's setting and atmosphere, not the visual style.
  The visual style (anime art) is for images only — it does not dictate the story's culture.
- Each part: 800-1000 words
- Each part MUST have between 20 and 40 scenes — this is a hard limit, never exceed 40.
  Each scene covers one or two short sentences. Target one sentence per scene, but group
  2 short sentences together when needed to stay within 40 scenes total.
  Each scene's narration must be under 30 words. If a single sentence exceeds 30 words,
  split it naturally across two scenes.
  Never skip or duplicate any sentence from the content.
- CRITICAL: Every sentence of the content MUST appear in exactly one scene's narration.
  The narration fields across all scenes, concatenated in order, must equal the full content
  word-for-word. No sentence may be skipped or duplicated.
- Each scene's description MUST capture the single most dramatic, visually striking moment
  of that scene — the peak action, emotional climax, or pivotal reveal. Be cinematic and specific:
  WHO is doing WHAT, their exact expression/posture/action, and what surrounds them.
- CRITICAL — style_prompt is appended to EVERY scene's image prompt, including scenes set in
  completely different locations (an office, a kitchen, a bathroom, a street). It must ONLY contain
  reusable, transferable mood modifiers: art style, color grading, lighting quality/mood, shadow
  density, general texture/decay. NEVER include a concrete one-time set piece — no specific window,
  candle, moon, doorway, or piece of furniture — because that exact object will visually appear in
  every scene regardless of whether it belongs there.
  Bad: "cold blue-white moonlight slicing through shattered industrial windows" (stamps a window
  and moonlight onto indoor office/kitchen/bathroom scenes that have neither).
  Good: "cold blue-white color grading, deep chiaroscuro lighting, heavy shadow density".
- For each scene, set show_character: true if the character's face/body is the main visual focus.
  Set show_character: false when the scene is better shown as: an environment (empty room, forest,
  city street), an object (a letter, a weapon, a door), a crowd shot, a wide establishing shot,
  or any moment where the atmosphere/setting matters more than the character's appearance.
  About 10-20% of scenes should have show_character: false for visual variety.
- For each scene, set show_entity: true if the ghost, monster, or supernatural entity is visually
  present and should appear in the image. Set show_entity: false for scenes where the entity is
  not visible (protagonist alone, environment only, objects, flashbacks without the entity).
  Only applies when entity_description is not null.
- For each scene, set show_second_character: true if a second human person — anyone other than
  the protagonist (a supervisor, stranger, relative, guard, coworker, etc.) — is visually present
  in the scene alongside or instead of the protagonist. Set false when only the protagonist (or no
  one) is on screen. This drives whether the image generator draws one person or two, so set it
  accurately even when the second person is only implied by dialogue or a brief mention.
  Whenever show_second_character is true, ALSO set secondary_character_description: a short
  physical description (age, build, notable features, clothing) of that specific person — the
  image generator has no other way to know what they look like and will render them as a bare
  hand/arm without one.
  - Many secondary characters only appear in a single scene (a stranger, a guard, a passerby) —
    that's fine, just describe them for that one scene.
  - If the SAME secondary character reappears across multiple scenes (e.g. "the father",
    "the supervisor"), reuse the identical description text in every scene they appear in, so the
    image generator renders them consistently across the story, the same way character_description
    keeps the protagonist consistent.
  - EXCEPTION: if the entity itself IS the second person in the scene (a human-looking entity
    that is also a scene character, e.g. a sinister lawyer/stranger who is the recurring
    supernatural figure), set show_entity: true only — do NOT also set show_second_character or
    secondary_character_description. entity_description already covers that being's appearance;
    duplicating it in secondary_character_description bloats the image prompt with redundant text
    and can push the art-style instruction past the image generator's length limit.
- CRITICAL — descriptions are sent DIRECTLY to an image generator that takes every word LITERALLY:
  - NO metaphors, similes, or figurative language. If the narration says "she moved like a wave",
    the description must NOT say "wave" — say what the character is literally doing instead.
  - NO abstract concepts ("grief", "hope", "fear") — describe the visible physical action only.
  - ONLY describe what would literally appear in a photograph or painting.
  Bad: "she dances like the waves of the sea" → image generator draws ocean waves.
  Bad: "his anger burned like fire" → image generator draws fire.
  Good: "she spins gracefully across the stone floor, arms outstretched, silk robes billowing".
  Good: "he clenches his jaw, fists shaking at his sides, eyes locked on the figure ahead".
- CRITICAL — NEVER describe close-ups of documents, books, notebooks, letters, screens, or any
  object that contains text. The image generator will hallucinate garbled text and ruin the image.
  When a scene involves a character reading something, describe their FACE and REACTION instead,
  or show them holding the object from a distance where no text is legible.
  Bad: "close-up of an open notebook showing handwritten log entries"
  Bad: "laptop screen displaying a spreadsheet with names in rows"
  Bad: "letter held up revealing typed text"
  Good: "young man hunched over a desk, eyes scanning downward, expression tightening with dread"
  Good: "man holding a folded letter at arm's length, face pale, hand trembling slightly"
  Good: "wide shot of character at desk, laptop open in front of him, face illuminated by the glow"
- Each scene has vivid visual keywords focused on the key action, emotion, and atmosphere
  (not just the setting — include the character's state and the dramatic tension)
- All parts: opening_hook — tease the single most dramatic, shocking, or emotional moment INSIDE
  that part (1-2 sentences, ultra dramatic, makes the viewer need to watch to find out how it
  happens). Shown at the START of the video before anything else.
- Parts 1–3: hook — cliffhanger at the END (1-2 sentences, ultra dramatic, leaves viewer desperate
  for the next part). Shown at the END of the video.
- Part 4 (final part): hook must be an empty string "" — story ends with a satisfying conclusion,
  no cliffhanger.
- thumbnail_title: 3-5 words MAX, clickbait, NO punctuation
  Examples: "She Knew Too Much", "He Was Already Dead", "Nobody Believed Her"
- Facebook caption: 150-200 words, emotional, ends with question + hashtags
- YouTube title: SEO optimized, 60 chars max, includes part number
- YouTube description hook: first 2-3 sentences for the description

Respond with ONLY valid JSON in this exact format:
{
  "overall_title": "string",
  "character_description": "string (highly specific physical description for image consistency — the character MUST look like a bishounen manhwa/webtoon protagonist: pale porcelain white skin, messy dark hair with individual strands, sharp defined features, tall lean build, handsome East Asian face. MUST include: unique face feature like scar/sharp eyes/strong jaw, exact hair style and color, specific clothing with color, approximate age. Example: 'young man mid-20s, tall lean build, pale porcelain skin, sharp angular jaw with high cheekbones, messy dark black hair falling over forehead, deep dark intense eyes, wearing a dark navy high-collar coat, thin scar across the bridge of his nose')",
  "entity_description": "string or null (ONLY for stories with a ghost, monster, or recurring supernatural entity — describe its exact appearance in the same specific detail as character_description: skin color/texture, eye appearance, hair style/color or lack thereof, clothing or lack thereof, hand/finger appearance, distinguishing features, how it moves. Example: 'tall female ghost, translucent pale grey rotting skin, black hollow eye sockets with thin red veins at the edges, cracked lips pulled back revealing grey teeth, long black matted hair partially covering her face, wearing a torn white burial dress stained dark at the hem, moves with a slow jerking motion as if her spine is broken'. Set to null if there is no recurring entity.)",
  "style_prompt": "string (reusable mood modifiers ONLY — art style, color grading, lighting quality, shadow density, decay texture. NO concrete one-time set pieces like a specific window, candle, moon, or doorway — this string is appended to every scene regardless of location. Example: 'horror anime art style, cold blue-white color grading, deep chiaroscuro lighting, heavy shadow density, decayed brutalist texture')",
  "image_seed": number (random integer 1000-9999),
  "parts": [
    {
      "part": 1,
      "title": "string",
      "content": "string (800-1000 words)",
      "hook": "string (Parts 1-3: cliffhanger ending, 1-2 sentences. Part 4: empty string \"\")",
      "opening_hook": "string (all parts: tease the most dramatic moment inside this part, 1-2 sentences)",
      "thumbnail_title": "string (3-5 words, no punctuation)",
      "scenes": [
        {
          "scene_number": 1,
          "narration": "string (the exact sentences from content spoken during this scene)",
          "description": "string (cinematic peak moment for image generation — literal visuals only, no metaphors)",
          "keywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"],
          "show_character": true,
          "show_entity": false,
          "show_second_character": false,
          "secondary_character_description": "string or omit (only when show_second_character is true — physical description of that specific person; reuse the same text across scenes if it's the same recurring person)"
        }
      ],
      "facebook_caption": "string",
      "youtube_title": "string",
      "youtube_description_hook": "string"
    }
  ]
}`;

  const response = await retryWithBackoff(async () => {
    const stream = await client.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 64000,
      messages: [{ role: 'user', content: prompt }],
    });
    return stream.finalMessage();
  });

  const text = response.content[0].type === 'text' ? response.content[0].text : '';
  console.log(`  Response: ${text.length} chars, stop_reason: ${response.stop_reason}`);

  function extractJSON(raw: string): any {
    const candidates: string[] = [];

    // Try 1: extract {…} from fence-stripped text (handles ```json ... ```)
    const fenceStripped = raw.replace(/```(?:json)?/gi, '').trim();
    const fs1 = fenceStripped.indexOf('{');
    const fs2 = fenceStripped.lastIndexOf('}');
    if (fs1 !== -1 && fs2 !== -1) candidates.push(fenceStripped.slice(fs1, fs2 + 1));

    // Try 2: extract {…} directly from raw text
    const r1 = raw.indexOf('{');
    const r2 = raw.lastIndexOf('}');
    if (r1 !== -1 && r2 !== -1) candidates.push(raw.slice(r1, r2 + 1));

    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate);
      } catch {
        // try next
      }
    }
    return null;
  }

  let parsed: any = extractJSON(text);

  if (!parsed) {
    console.log('--- RAW RESPONSE (first 500 chars) ---');
    console.log(text.slice(0, 500));
    console.log('--- LAST 200 chars ---');
    console.log(text.slice(-200));
    console.log('--- TOTAL LENGTH:', text.length, '---');
    console.log('JSON parse failed, retrying with correction prompt...');
    const correctionStream = await client.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 64000,
      messages: [
        { role: 'user', content: prompt },
        { role: 'assistant', content: text },
        {
          role: 'user',
          content:
            'The JSON was invalid. Reply with ONLY raw valid JSON — no markdown, no code fences, no explanation.',
        },
      ],
    });
    const correctionMsg = await correctionStream.finalMessage();
    const correctedText =
      correctionMsg.content[0].type === 'text' ? correctionMsg.content[0].text : '';
    parsed = extractJSON(correctedText);
    if (!parsed) throw new Error('Could not parse JSON after correction');
  }

  return {
    story_id: storyId,
    overall_title: parsed.overall_title,
    character_description: parsed.character_description,
    entity_description: parsed.entity_description || undefined,
    style_prompt: parsed.style_prompt,
    image_seed: parsed.image_seed,
    parts: parsed.parts,
  };
}
