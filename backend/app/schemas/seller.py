from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field
from app.schemas.user import UserResponse

class SellerResponse(BaseModel):
    """
    View representation for Seller information.
    Embedded with standard user profile elements.
    """
    id: str = Field(..., alias="_id")
    user_id: str
    shop_name: str
    seller_category: str
    cnic_number: str
    business_registration_number: Optional[str] = None
    document_url: str
    verification_status: str
    verified_at: Optional[datetime] = None
    verified_by: Optional[str] = None
    rejection_reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    
    # Embedded user details for a unified presentation
    user: Optional[UserResponse] = None

    class Config:
        populate_by_name = True
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }


class PublicSellerProfileResponse(BaseModel):
    """
    Public-safe shop profile — exposes only what a visitor is allowed to see.
    Deliberately excludes CNIC number, document_url, rejection_reason, verified_by,
    hashed_password, biometric_match_score, and all other sensitive fields.
    """
    seller_id: str                    # sellers collection _id
    user_id: str                      # users collection _id
    shop_name: str
    seller_category: str
    verification_status: str          # approved | pending | rejected
    is_verified: bool                 # True only when status == "approved"
    cnic_verified: bool               # from user doc
    phone_verified: bool              # from user doc
    biometric_verified: bool          # True when biometric_match_score >= 0.65
    seller_name: str                  # user.name
    city: Optional[str] = None        # user.city
    member_since: datetime            # user.created_at
    total_listings: int = 0           # live count from listings collection
    total_views: int = 0              # sum of views across all listings

    class Config:
        json_encoders = {
            datetime: lambda v: v.isoformat()
        }
