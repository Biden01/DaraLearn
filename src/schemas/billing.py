from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class PlanOption(BaseModel):
    months: int
    amount: int


class BillingConfig(BaseModel):
    price_per_month: int
    currency: str = "KZT"
    options: list[PlanOption]
    provider: str
    kaspi_pay_link: str = ""
    kaspi_phone: str = ""
    kaspi_recipient: str = ""
    enforcement: bool = False


class SubscriptionStatus(BaseModel):
    is_active: bool
    end_date: Optional[date] = None
    days_left: int = 0


class PaymentCreate(BaseModel):
    months: int = Field(1, ge=1, le=12)


class PaymentClaim(BaseModel):
    note: Optional[str] = Field(None, max_length=500)


class PaymentResponse(BaseModel):
    id: int
    months: int
    amount: int
    currency: str
    status: str
    provider: str
    reference: str
    note: Optional[str] = None
    created_at: datetime
    claimed_at: Optional[datetime] = None
    paid_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class AdminPaymentItem(PaymentResponse):
    user_id: int
    user_name: str
    user_phone: str | None = None


class AdminPaymentList(BaseModel):
    items: list[AdminPaymentItem]
    total: int


class AdminReject(BaseModel):
    note: Optional[str] = Field(None, max_length=500)


class KaspiWebhook(BaseModel):
    reference: str
    status: str
    amount: int
    external_id: Optional[str] = None
