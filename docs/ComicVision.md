# ComicVision

## From clinical data to personalized visual storytelling

**Project:** Big Berlin Hack --- F13 Challenge\
**Status:** Hackathon proof of concept\
**Initial use case:** Type 2 diabetes education

## 1. The unmet need

Patient education and engagement remain important challenges in healthcare. During consultations, clinicians often have limited time to communicate complex conditions, long-term risks and the importance of treatment. Patients may receive statistics, static diagrams, brochures or verbal explanations that are difficult to connect to their everyday lives.

Population-level statistics can communicate the magnitude of a risk, but they do not necessarily help a person understand what that risk might mean for their own future, relationships, independence or quality of life. Knowing about a complication is not the same as understanding its lived consequences.

Limited understanding and emotional engagement may contribute to difficulties with treatment adherence. However, adherence is multifactorial: affordability, access, treatment burden, side effects, health beliefs and social circumstances also matter. The goal is to support patients rather than blame them.

## 2. The idea

ComicVision is a personalized visual storytelling pipeline that translates clinically reviewed information into illustrated comics, interactive storyboards and potentially short animated movies using F13's native vector generation model.

Instead of presenting a patient with an isolated statistic about diabetes complications, the system creates a relatable protagonist and illustrates possible future trajectories through meaningful everyday experiences.

**Core hypothesis:** Relatable, visually coherent and emotionally meaningful narratives may improve understanding, recall, engagement and confidence in discussing treatment options.

The experience should communicate both the seriousness of a condition and the opportunities to act, without presenting hypothetical outcomes as inevitable predictions.

## 3. Initial use case: Type 2 diabetes

Daniel is a 47-year-old man living with obesity and type 2 diabetes. He is a warm, approachable character with a recognizable appearance, relationships and everyday routines. His initial visual identity is shared across both scenarios.

The prototype presents two illustrative futures beginning from the same clinical and personal circumstances.

### Scenario A --- A future supported by diabetes management

Daniel learns about diabetes, discusses treatment with his healthcare team and gradually integrates feasible changes into his daily routine. He receives support, attends follow-up appointments and participates in monitoring and preventive care.

The story emphasizes agency, achievable goals, maintaining independence and enjoying meaningful moments with loved ones. Appropriate management can reduce complication risks, but cannot guarantee a complication-free future.

### Scenario B --- A future with severe complications

The story begins with the same Daniel and shared narrative foundation. From Scene 8, the storyline branches into a more severe hypothetical trajectory involving progressive diabetes-related complications, vision impairment, blindness, loss of independence and ultimately death from severe diabetes-related complications.

The emotional focus is on how complications may affect everyday activities, relationships and quality of life. Blindness is not itself presented as a cause of death, nor is either outcome presented as inevitable.

The severe ending is an optional, explicitly consented educational scenario. A gentler alternative should be available. The experience ends with actionable information, support and an opportunity to discuss concerns with a clinician.

## 4. Patient preferences and personalization

Before generating a story, a brief optional preference-gathering interaction could capture:

  --------------------------------------------------------------------------------------------
  Dimension                           Example preferences
  ----------------------------------- --------------------------------------------------------
  Language and literacy               Preferred language, simple or detailed explanations

  Visual format                       Comic, storyboard, illustrated narrative, short movie

  Character                           Age range, appearance, optional resemblance to patient

  Everyday context                    Family, hobbies, work, activities that matter

  Personal goals                      Independence, spending time with loved ones, mobility

  Emotional intensity                 Reassuring, balanced, direct; opt-in severe outcomes

  Accessibility                       Larger text, narration, high contrast, captions

  Interaction                         Guided by clinician or self-paced at home
  --------------------------------------------------------------------------------------------

Preferences should be voluntary and editable. Personalization must not infer sensitive characteristics, exploit emotional vulnerabilities or use a patient's likeness without permission. The hackathon demo can use synthetic profiles only.

## 5. Proposed generation pipeline

``` mermaid
flowchart TD
    A[Clinically reviewed condition knowledge] --> C[Structured narrative planner]
    B[Optional patient preferences] --> C
    C --> D[Shared character and scene specifications]
    D --> E[Alternative scenario storyboards]
    E --> F[F13 vector image generation]
    F --> G[SVG validation and visual consistency checks]
    G --> H[Comic or interactive storyboard]
    G --> I[Optional animation and narration]
    H --> J[Reflection and actionable education]
    I --> J
```

1.  **Clinical knowledge layer:** Define reviewed disease facts, possible complications, protective actions and uncertainty. Avoid invented statistics.
2.  **Preference layer:** Collect only the information needed to tailor presentation and narrative relevance.
3.  **Narrative planner:** Use an LLM or predefined templates to produce structured scenes with a shared starting point, branch identifiers, captions, clinical messages and visual prompts.
4.  **Character specification:** Preserve Daniel's facial features, body proportions, clothing palette and recognizable identity across scenes, allowing deliberate changes as the story progresses.
5.  **F13 generation:** Generate vector artwork for each scene using the character specification and scene prompt. Test whether reference conditioning or reusable assets are supported.
6.  **Validation and assembly:** Check SVG safety, rendering, consistency, clinical accuracy and accessibility. Assemble panels with editable captions and navigation.
7.  **Optional movie layer:** Animate compatible SVG elements through transitions, pan, zoom or layer-based motion; add narration and captions. This is a downstream rendering step, not an assumed native F13 video capability.
8.  **Reflection:** Ask what the patient understood, what matters to them and what they would like to discuss with their healthcare team.

## 6. Why F13?

Native vector output offers a potential advantage over conventional raster image generation: artwork can remain scalable, editable and potentially composable. The prototype can explore reusable character elements, targeted changes to scenes, accessible layouts and responsive rendering without regenerating an entire illustration.

These capabilities depend on the structure and quality of the actual SVG output. Semantic layer separation, character consistency and precise editing must be tested rather than assumed.

## 7. Hackathon MVP

-   One condition: type 2 diabetes.
-   One consistent protagonist: Daniel.
-   Two alternative storyboards with a shared opening and a severe branch from Scene 8.
-   A small preference selector for language, visual format and emotional intensity.
-   F13-generated vector panels rendered in a browser.
-   A side-by-side or branching story experience with clinically reviewed captions.
-   A closing reflection and practical next steps.

**Stretch goals:** reusable SVG components, animated transitions, text-to-speech, additional characters and conditions.

## 8. Potential healthcare workflow and customers

The initial setting is primary care or diabetes education. A clinician or diabetes educator selects a reviewed story during a consultation, adapts the presentation to the patient's preferences and shares an accessible version for later review. The patient can revisit the story and prepare questions for follow-up.

Potential B2B customers include primary care practices, diabetes clinics, patient education providers and digital health platforms. The value proposition is reusable, adaptable educational content that supports meaningful conversations rather than replacing them.

## 9. Evaluation and safeguards

Evaluate comprehension, recall, perceived relevance, emotional comfort, self-efficacy and intention to discuss or follow agreed care plans. Compare the experience with conventional static education. Longer-term adherence or clinical benefits would require separate evaluation.

The system is intended as an educational prototype, not an individualized prognosis, diagnostic system or treatment recommendation engine. Clinical review, uncertainty communication, informed choice, accessibility, privacy and avoidance of stigma are essential. Severe scenarios should never be used to frighten patients into compliance.

## 10. Pitch

**What if patients could see a possible future, instead of only hearing a statistic about it?**

ComicVision uses F13's vector generation model to transform clinical information into relatable, personalized visual stories. Starting with diabetes, we demonstrate how one character can experience two different possible futures, helping patients connect medical knowledge with what matters in their lives.

Our vision is to make patient education not only understandable, but meaningful, memorable and actionable.

## 11. Open questions

-   Which F13 capabilities support character consistency and reusable vector elements?
-   What degree of personalization is useful without becoming intrusive?
-   How do patients respond to different narrative intensities?
-   Can visual storytelling improve comprehension compared with static education?
-   What clinical review process is needed before real-world deployment?

**Draft assumptions:** The positive trajectory and shared narrative are summarized at concept level; exact existing scene captions are not reproduced here. The proposed preference interface, technical architecture and evaluation plan are design suggestions, not implemented or validated features.
