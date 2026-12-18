from django.contrib import admin
from .models import Department, Program, AcademicSession, ResidentialHall, Course, CourseOffering, SemesterResult, CourseGrade

admin.site.register(Department)
admin.site.register(Program)
admin.site.register(AcademicSession)
admin.site.register(ResidentialHall)
admin.site.register(Course)
admin.site.register(CourseOffering)
admin.site.register(SemesterResult)
admin.site.register(CourseGrade)