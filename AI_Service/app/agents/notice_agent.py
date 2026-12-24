import re
from app.config import settings

SESSION_RE = re.compile(r"\b(20\d{2}-\d{2})\b")


def draft_targeted_notice(raw_text: str, author_role: str = "REGISTRAR") -> dict:
    """Polishes a rough staff draft into a formal MBSTU notice and recommends exact target audience
    (Role, Program, Session) so irrelevant groups are never notified.
    """
    low = raw_text.lower()

    # Audience detection
    if any(k in low for k in ("faculty", "teacher", "meeting", "academic committee", "examiner")):
        target_role = "TEACHER"
    elif any(k in low for k in ("alumni", "passed out", "convocation", "graduated")):
        target_role = "ALUMNI"
    elif any(k in low for k in ("everyone", "all member", "holiday", "campus closed")):
        target_role = "ALL"
    else:
        target_role = "STUDENT"

    if "msc" in low or "m.sc" in low or "postgraduate" in low:
        target_program = "MSc"
    elif "bsc" in low or "b.sc" in low or "undergraduate" in low or target_role == "STUDENT":
        target_program = "BSc"
    else:
        target_program = "All"

    m_sess = SESSION_RE.search(raw_text)
    target_session = m_sess.group(1) if m_sess else "All"

    cleaned = raw_text.strip().rstrip(".")
    first_sentence = cleaned.split(".")[0][:90].strip()
    suggested_title = f"Official Notice — {first_sentence}" if first_sentence else "Department of CSE Official Notice"
    polished_body = (
        f"This is to notify all concerned ({target_role} • {target_program}"
        f"{' • Session ' + target_session if target_session != 'All' else ''}) of the Department of Computer Science and Engineering, MBSTU: "
        f"{cleaned}. Please comply within the announced schedule."
    )

    used_llm = False
    if settings.gemini_api_key and settings.gemini_api_key != "your_gemini_api_key_here":
        try:
            from google import genai
            client = genai.Client(api_key=settings.gemini_api_key)
            prompt = (
                f"Rewrite this rough university notice into a concise, formal 2-sentence official notice "
                f"for the Department of CSE, MBSTU (Author role: {author_role}).\nDraft: {raw_text}"
            )
            res = client.models.generate_content(model=settings.gemini_model, contents=prompt)
            if res.text:
                polished_body = res.text.strip()
                used_llm = True
        except Exception:
            pass

    return {
        "suggested_title": suggested_title,
        "polished_body": polished_body,
        "recommended_target_role": target_role,
        "recommended_program": target_program,
        "recommended_session": target_session,
        "used_gemini": used_llm,
    }
