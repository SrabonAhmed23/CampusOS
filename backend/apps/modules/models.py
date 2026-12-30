from django.db import models


class ModuleRegistry(models.Model):
    """Role-scoped modular registry for CampusOS."""

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        COMING_SOON = "COMING_SOON", "Coming Soon"

    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    allowed_roles = models.CharField(
        max_length=200,
        default="ALL",
        help_text="Comma-separated roles (e.g. SUPER_ADMIN,CHAIRMAN,REGISTRAR) or ALL",
    )
    is_enabled = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=10)

    class Meta:
        ordering = ["display_order", "name"]

    def is_visible_to(self, role: str) -> bool:
        if role == "SUPER_ADMIN":
            return True
        if self.allowed_roles.strip().upper() == "ALL":
            return True
        roles = [r.strip().upper() for r in self.allowed_roles.split(",") if r.strip()]
        return role.upper() in roles

    def __str__(self) -> str:
        return f"{self.name} [{self.status}]"