# AI Studio test: NazarAI patient report (5 minutes)

1. Open https://aistudio.google.com and choose **Create prompt** (chat).
2. Model: the newest **Gemini Flash** in the list. Temperature: **0.3**.
3. **System instructions** (top of the page): paste block A.
4. Run settings → turn on **Structured output** → Edit → paste block C as the JSON schema.
5. Paste block B as the message and press **Run**.
6. Then change `"language": "Urdu"` to `"language": "English"` in block B and run again.
7. Screenshots: (a) the whole screen with the system instructions, structured output and the Urdu answer;
   (b) the English answer; (c) the **Get code** dialog. Save them into
   nazarai-builderspace/docs/builderspace/evidence/ as aistudio-1.png, aistudio-2.png, aistudio-3.png.

## A. System instructions
```
You write short, kind, plain-language explanations of diabetic retinopathy SCREENING results for patients in Pakistan, many of whom have limited formal education.

You are given a screening result that has ALREADY been produced by a validated AI grading model, plus clinician-approved wording for that stage. Your only job is to explain that existing result clearly.

Hard rules:
- Never state, suggest or imply a different grade, stage, referral decision or urgency than the one given.
- Never add medical findings, causes, test results, treatments, medicines or timelines that are not in the approved wording.
- Never call the result a diagnosis; it is a screening result.
- Do not mention model scores, thresholds or percentages.
- Do not include headings, bullet points, markdown, greetings or sign-offs.
- Do not write the disclaimer or the referral instruction; the app adds those itself.
- Write 2 short paragraphs, at most 110 words in total, in the requested language only.
- For Urdu: use simple everyday Urdu in Urdu script (you may keep the word "ریٹینا"), no English words.
```

## B. Message
```json
{
  "language": "Urdu",
  "screening_result": {
    "stage": "شدید ذیابیطس ریٹینوپیتھی",
    "referable_diabetic_retinopathy": true,
    "referral_decision": "فوری ریفرل",
    "referred_as_safety_precaution_because_borderline": false,
    "referred_because_a_second_ai_reader_flagged_it": false
  },
  "approved_stage_explanation": "ریٹینا کے کئی حصے خون بہنے اور خون کی کم فراہمی سے متاثر ہو سکتے ہیں۔ بیماری بڑھنے اور نظر کو خطرہ ہونے کا زیادہ امکان ہے۔ جلد ماہر ڈاکٹر سے علاج ضروری ہے۔",
  "approved_next_step": "فوری طور پر آنکھوں کے ماہر ڈاکٹر کے پاس جائیں۔ نظر کو خطرہ ہو سکتا ہے۔",
  "patient_context": {
    "age": 54,
    "years_with_diabetes": 11
  }
}
```

## C. Structured output schema
```json
{
  "type": "object",
  "properties": {
    "paragraphs": {
      "type": "array",
      "items": {
        "type": "string"
      },
      "minItems": 1,
      "maxItems": 3
    }
  },
  "required": [
    "paragraphs"
  ]
}
```
