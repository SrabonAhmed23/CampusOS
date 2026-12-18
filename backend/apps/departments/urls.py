from django.urls import path
from .views import (
    DepartmentListView, SessionListView, HallListView, FacultyListView,
    CourseListView, CourseOfferingHistoryView, CTMarksSheetView, CTMarksSaveView,
    CTMarksOverviewView, KnowledgeResourceListCreateView, KnowledgeResourceActionView, KnowledgeResourceDownloadView,
    KnowledgeZipUploadView, KnowledgeZipActionView, KnowledgeZipDownloadView, UploaderProfileDetailView,
    ConsultationView, ConsultationBookingActionView,
    LibraryBookRequestView, LibraryBookUpvoteView, DepartmentNoticeView,
)

urlpatterns = [
    path("departments/", DepartmentListView.as_view(), name="department-list"),
    path("sessions/", SessionListView.as_view(), name="session-list"),
    path("halls/", HallListView.as_view(), name="hall-list"),
    path("faculty/", FacultyListView.as_view(), name="faculty-list"),
    path("courses/", CourseListView.as_view(), name="course-list"),
    path("courses/<str:code>/offerings/", CourseOfferingHistoryView.as_view(), name="course-offerings"),
    path("ct-marks/", CTMarksSheetView.as_view(), name="ct-marks-sheet"),
    path("ct-marks/overview/", CTMarksOverviewView.as_view(), name="ct-marks-overview"),
    path("ct-marks/save/", CTMarksSaveView.as_view(), name="ct-marks-save"),
    path("knowledge/", KnowledgeResourceListCreateView.as_view(), name="knowledge-list-create"),
    path("knowledge/<int:pk>/action/", KnowledgeResourceActionView.as_view(), name="knowledge-action"),
    path("knowledge/<int:pk>/open/", KnowledgeResourceDownloadView.as_view(), name="knowledge-open"),
    path("knowledge/zip/", KnowledgeZipUploadView.as_view(), name="knowledge-zip-upload"),
    path("knowledge/zip/<int:bundle_id>/action/", KnowledgeZipActionView.as_view(), name="knowledge-zip-action"),
    path("knowledge/zip/<int:bundle_id>/download/", KnowledgeZipDownloadView.as_view(), name="knowledge-zip-download"),
    path("knowledge/uploader/<int:user_id>/", UploaderProfileDetailView.as_view(), name="knowledge-uploader-profile"),
    path("consultations/", ConsultationView.as_view(), name="consultations"),
    path("consultations/<int:booking_id>/action/", ConsultationBookingActionView.as_view(), name="consultation-action"),
    path("library/requests/", LibraryBookRequestView.as_view(), name="library-requests"),
    path("library/requests/<int:req_id>/upvote/", LibraryBookUpvoteView.as_view(), name="library-request-upvote"),
    path("notices/", DepartmentNoticeView.as_view(), name="department-notices"),
]