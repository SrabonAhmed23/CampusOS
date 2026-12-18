from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import ModuleRegistry


class ModuleRegistrySerializer(serializers.ModelSerializer):
    class Meta:
        model = ModuleRegistry
        fields = ["id", "code", "name", "description", "status", "allowed_roles", "is_enabled", "display_order"]


class ModuleListView(APIView):
    """Returns ONLY the modules allowed for the logged-in user's role."""
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        mods = ModuleRegistry.objects.all()
        if request.user and request.user.is_authenticated:
            role = "SUPER_ADMIN" if request.user.is_superuser else request.user.role
            filtered = [m for m in mods if m.is_visible_to(role)]
            # Non-admins only see ACTIVE or COMING_SOON modules (hide internal sprint placeholders)
            if role != "SUPER_ADMIN":
                filtered = [m for m in filtered if m.status in ("ACTIVE", "COMING_SOON")]
            return Response(ModuleRegistrySerializer(filtered, many=True).data)
        public_mods = [m for m in mods if m.allowed_roles == "ALL" and m.status == "ACTIVE"]
        return Response(ModuleRegistrySerializer(public_mods, many=True).data)