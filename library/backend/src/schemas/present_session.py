from datetime import datetime

from pydantic import BaseModel


class PresentationSessionCreate(BaseModel):
    presentation_id: int


class PresentationSessionOwnerResponse(BaseModel):
    """What the teacher who started the show gets back."""
    show_code: str
    pairing_token: str
    presentation_id: int
    title: str
    slide_count: int
    current_slide: int
    expires_at: datetime


class PresentationSessionPublicResponse(BaseModel):
    """What anyone with the show code gets: enough for the classroom screen to
    render slides, never the pairing token."""
    show_code: str
    title: str
    slide_count: int
    slide_urls: list[str]
    current_slide: int
    expires_at: datetime


class PairingTokenResponse(BaseModel):
    pairing_token: str
