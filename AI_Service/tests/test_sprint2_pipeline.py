import unittest
from fastapi.testclient import TestClient
from app.main import app
from app.services.document_ingestor import chunk_text, extract_keywords
from app.agents.notice_agent import draft_targeted_notice


class TestSprint2Pipeline(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_semantic_chunking_and_keywords(self):
        sample = ("Operating Systems CSE3101 process scheduling deadlocks memory paging virtual memory " * 25).strip()
        chunks = chunk_text(sample, chunk_size=300, overlap=50)
        self.assertGreaterEqual(len(chunks), 3)
        kws = extract_keywords(sample, top_k=8)
        self.assertIn("memory", kws)
        self.assertIn("scheduling", kws)

    def test_targeted_notice_draft_agent(self):
        out = draft_targeted_notice(
            "All BSc 2023-24 students must submit CSE2205 assignment before Monday",
            author_role="REGISTRAR",
        )
        self.assertEqual(out["recommended_target_role"], "STUDENT")
        self.assertEqual(out["recommended_program"], "BSc")
        self.assertEqual(out["recommended_session"], "2023-24")

        res = self.client.post(
            "/ai/notices/draft",
            json={"raw_text": "Faculty academic committee meeting tomorrow at 11 AM", "author_role": "CHAIRMAN"},
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["recommended_target_role"], "TEACHER")

    def test_study_tutor_endpoint(self):
        res = self.client.post(
            "/ai/tutor/ask",
            json={"course_code": "CSE2205", "question": "Explain Strategy vs Facade pattern", "days_until_exam": 3},
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["course_code"], "CSE2205")
        self.assertEqual(len(body["exam_prep_plan"]), 3)
        self.assertGreaterEqual(len(body["pyq_heatmap"]), 3)

    def test_result_extractor_endpoint(self):
        sample_txt = b"CSE2201 CSE2205\nCE24029 A+ A 3.91\nCE24030 F B+ 2.80\n"
        res = self.client.post(
            "/ai/results/extract",
            files={"file": ("semester_result.txt", sample_txt, "text/plain")},
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["total_students_extracted"], 2)
        self.assertEqual(body["passed_count"], 1)
        self.assertEqual(body["backlog_or_fail_count"], 1)
        self.assertIn("CSE2205", body["detected_courses"])

    def test_fuzzy_knowledge_search_and_disambiguation(self):
        from app.agents.knowledge_agent import match_knowledge_items
        sample_items = [
            {"id": 1, "semester_code": "2Y1S", "course_code": "CSE2101", "title": "OOP All CT", "contributor": "Taha Vai (20th Batch)", "batch_label": "20th Batch", "teacher_name": "Md. Mahfuz Reza"},
            {"id": 2, "semester_code": "2Y2S", "course_code": "CSE2203", "title": "DBMS Notes", "contributor": "Taha Vai (19th Batch)", "batch_label": "19th Batch", "teacher_name": "Prof. Nasir"},
            {"id": 3, "semester_code": "2Y2S", "course_code": "CSE2207", "title": "MI 8086 Sheet", "contributor": "Hadi Vai (20th Batch)", "batch_label": "20th Batch", "teacher_name": "Md. Mahfuz Reza"},
        ]
        # Typo tolerance: "taaha vai 2nd year 2nd semester note"
        r1 = match_knowledge_items("taaha vai 2nd year 2nd semester note", sample_items)
        self.assertEqual(r1["detected_sem"], "2Y2S")
        self.assertEqual(len(r1["matched"]), 1)
        self.assertEqual(r1["matched"][0]["id"], 2)

        # Ambiguity: "taha vai note" matches two different batches -> asks for clarification!
        r2 = match_knowledge_items("taha vai note", sample_items)
        self.assertTrue(r2["needs_disambiguation"])
        self.assertGreaterEqual(len(r2["follow_ups"]), 2)


if __name__ == "__main__":
    unittest.main()
