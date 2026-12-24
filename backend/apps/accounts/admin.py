from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, StudentProfile, TeacherProfile, AuditLog


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ("username", "full_name", "email", "role", "department", "approval_status")
    list_filter = ("role", "department", "approval_status")
    fieldsets = UserAdmin.fieldsets + (
        ("CampusOS Profile", {"fields": ("full_name", "father_name", "role", "phone", "nid_or_birth_id", "blood_group", "department", "approval_status", "approval_note")}),
    )


admin.site.register(StudentProfile)
admin.site.register(TeacherProfile)
admin.site.register(AuditLog)