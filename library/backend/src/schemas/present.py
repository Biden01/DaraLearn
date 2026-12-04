from datetime import datetime

from pydantic import BaseModel


class PresentationResponse(BaseModel):
    id: int
    title: str
    source: str
    status: str
    slide_count: int
    slide_urls: list[str]
    error_message: str | None = None
    created_at: datetime

    @classmethod
    def from_model(cls, presentation, slide_urls: list[str]) -> "PresentationResponse":
        return cls(
            id=presentation.id,
            title=presentation.title,
            source=presentation.source.value,
            status=presentation.status.value,
            slide_count=presentation.slide_count,
            slide_urls=slide_urls,
            error_message=presentation.error_message,
            created_at=presentation.created_at,
        )
