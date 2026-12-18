import unittest
from fastapi.testclient import TestClient
from app.main import app
from app.agents.copilot import CampusCopilotFacade
from app.agents.classroom_integrity_agent import analyze_submissions
from app.schemas import SimilarityCheckRequest, SubmissionItem


class TestCampusOSAIService(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.facade = CampusCopilotFacade()

    def test_health_and_agent_catalog(self):
        res = self.client.get("/ai/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["registered_agents"], 5)

        cat = self.client.get("/ai/agents")
        self.assertEqual(cat.status_code, 200)
        names = [a["name"] for a in cat.json()]
        self.assertIn("academic_advisor_agent", names)
        self.assertIn("knowledge_hub_agent", names)
        self.assertIn("governance_summary_agent", names)

    def test_role_guardrails_on_router(self):
        # Student cannot route to GovernanceSummaryAgent even if asking about audit logs
        chosen_student = self.facade._select_agent("show pending approvals and weekly log", "STUDENT")
        self.assertIsNone(chosen_student)

        # Chairman CAN route to GovernanceSummaryAgent
        chosen_chairman = self.facade._select_agent("show pending approvals and weekly log", "CHAIRMAN")
        self.assertIsNotNone(chosen_chairman)
        self.assertEqual(chosen_chairman.name, "governance_summary_agent")

    def test_exact_copy_and_similarity_detector(self):
        req = SimilarityCheckRequest(
            course_code="CSE2205",
            assignment_title="UML Diagram Report",
            submissions=[
                SubmissionItem(student_id="CE24029", content="The Facade pattern provides a unified interface to a set of interfaces in a subsystem."),
                SubmissionItem(student_id="CE24030", content="The Facade pattern provides a unified interface to a set of interfaces in a subsystem."),
                SubmissionItem(student_id="CE24028", content="Dijkstra shortest path algorithm uses a priority queue for non-negative edge weights."),
            ],
        )
        out = analyze_submissions(req)
        self.assertEqual(out.total_submissions, 3)
        self.assertEqual(len(out.flagged_pairs), 1)
        self.assertEqual(out.flagged_pairs[0].match_type, "EXACT_COPY")
        self.assertEqual(out.flagged_pairs[0].student_a, "CE24029")
        self.assertEqual(out.flagged_pairs[0].student_b, "CE24030")

    def test_cgpa_planner_endpoint(self):
        res = self.client.post(
            "/ai/analyze/cgpa",
            json={
                "current_earned_credits": 19.75,
                "current_cgpa": 3.91,
                "required_graduation_credits": 160.0,
                "planned_courses": [
                    {"code": "CSE2205", "credit": 2.0, "expected_gp": 4.0},
                    {"code": "CSE2201", "credit": 3.0, "expected_gp": 3.75},
                ],
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["projected_earned_credits"], 24.75)
        self.assertAlmostEqual(data["projected_cgpa"], 3.90, places=2)
        self.assertFalse(data["eligible_after_semester"])


if __name__ == "__main__":
    unittest.main()
