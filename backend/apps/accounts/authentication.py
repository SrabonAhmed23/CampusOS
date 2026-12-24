"""HttpOnly Cookie + Bearer Header JWT Authentication for CampusOS."""
from rest_framework_simplejwt.authentication import JWTAuthentication


class CookieOrHeaderJWTAuthentication(JWTAuthentication):
    """Reads JWT access token from Authorization header OR HttpOnly 'campusos_access' cookie.
    Protects browser sessions against XSS token theft (no localStorage needed).
    """

    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            return super().authenticate(request)
        raw_token = request.COOKIES.get("campusos_access")
        if not raw_token:
            return None
        validated_token = self.get_validated_token(raw_token)
        return self.get_user(validated_token), validated_token
