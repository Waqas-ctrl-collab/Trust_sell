import logging
from datetime import datetime
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from app.config.db import get_collection
from app.schemas.seller import SellerResponse, PublicSellerProfileResponse
from app.schemas.user import UserResponse
from app.services.security import get_current_active_user, RequireRole
from bson import ObjectId

logger = logging.getLogger("trust_sell.sellers")
router = APIRouter(prefix="/sellers", tags=["Sellers"])

async def _build_seller_response(seller_doc: dict) -> dict:
    """Helper to populate the nested user data in a seller document."""
    seller_doc["_id"] = str(seller_doc["_id"])
    user_id = seller_doc.get("user_id")
    
    users_collection = get_collection("users")
    user_doc = await users_collection.find_one({"_id": ObjectId(user_id)})
    
    if user_doc:
        user_doc["_id"] = str(user_doc["_id"])
        seller_doc["user"] = user_doc
    return seller_doc

@router.get("/me", response_model=SellerResponse)
async def get_my_seller_profile(current_user: dict = Depends(RequireRole(["seller"]))):
    """
    Get the seller verification profile and status for the currently logged-in seller.
    """
    sellers_collection = get_collection("sellers")
    seller = await sellers_collection.find_one({"user_id": current_user["id"]})
    
    if not seller:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seller profile not found for this account."
        )
        
    return await _build_seller_response(seller)


@router.get("/pending", response_model=List[SellerResponse])
async def list_pending_sellers(admin_user: dict = Depends(RequireRole(["admin"]))):
    """
    Admin Only: List all sellers currently in 'pending' status awaiting identity validation.
    """
    sellers_collection = get_collection("sellers")
    cursor = sellers_collection.find({"verification_status": "pending"})
    
    pending_sellers = []
    async for seller in cursor:
        populated = await _build_seller_response(seller)
        pending_sellers.append(populated)
        
    return pending_sellers


@router.post("/{seller_id}/verify", response_model=SellerResponse)
async def verify_seller(
    seller_id: str,
    approve: bool,
    rejection_reason: str = None,
    admin_user: dict = Depends(RequireRole(["admin"]))
):
    """
    Admin Only: Approve or Reject a seller's identity and onboarding application.
    Updates the seller's trust status dynamically.
    """
    sellers_collection = get_collection("sellers")
    
    if not ObjectId.is_valid(seller_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid seller ID format."
        )

    seller = await sellers_collection.find_one({"_id": ObjectId(seller_id)})
    if not seller:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seller profile not found."
        )

    # Calculate status update details
    status_value = "approved" if approve else "rejected"
    update_data = {
        "verification_status": status_value,
        "verified_at": datetime.utcnow() if approve else None,
        "verified_by": admin_user["id"],
        "rejection_reason": rejection_reason if not approve else None,
        "updated_at": datetime.utcnow()
    }

    try:
        await sellers_collection.update_one(
            {"_id": ObjectId(seller_id)},
            {"$set": update_data}
        )
        
        # Load updated record
        updated_seller = await sellers_collection.find_one({"_id": ObjectId(seller_id)})
        logger.info(f"Admin {admin_user.get('email')} updated seller {seller_id} status to {status_value}")
        return await _build_seller_response(updated_seller)
        
    except Exception as e:
        logger.error(f"Failed to update seller verification status: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error processing seller verification status change."
        )


@router.get("/shop/{user_id}", response_model=PublicSellerProfileResponse)
async def get_public_seller_shop(user_id: str):
    """
    Public endpoint — returns a seller's shop profile page data.

    Security notes:
    - No authentication required (public page).
    - Sensitive fields (CNIC number, document_url, biometric_match_score, rejection_reason,
      verified_by, hashed_password) are NEVER included in the response.
    - Only approved sellers are shown as verified — pending/rejected are still accessible
      but their is_verified flag will be False so the UI can warn the visitor.
    - user_id is validated as a proper ObjectId to prevent injection.
    - listing counts are computed server-side (no raw aggregation exposure).
    """
    if not ObjectId.is_valid(user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid seller ID."
        )

    users_collection = get_collection("users")
    sellers_collection = get_collection("sellers")
    listings_collection = get_collection("listings")

    # 1. Load user — must exist and be a seller
    user = await users_collection.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seller not found.")

    if user.get("role") not in ("seller", "brand"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This profile is not a seller account."
        )

    # 2. Load seller record
    seller = await sellers_collection.find_one({"user_id": user_id})
    if not seller:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop profile not found.")

    # 3. Compute live listing stats — only count active listings
    total_listings = await listings_collection.count_documents(
        {"seller_id": user_id, "status": "active"}
    )

    # 4. Sum total views across all seller listings
    pipeline = [
        {"$match": {"seller_id": user_id}},
        {"$group": {"_id": None, "total_views": {"$sum": "$views"}}}
    ]
    agg_result = await listings_collection.aggregate(pipeline).to_list(length=1)
    total_views = agg_result[0]["total_views"] if agg_result else 0

    # 5. Build safe public response — no sensitive fields
    is_verified = seller.get("verification_status") == "approved"
    biometric_verified = user.get("biometric_match_score", 0.0) >= 0.65

    logger.info(f"Public shop profile accessed for user_id={user_id} shop={seller.get('shop_name')}")

    return PublicSellerProfileResponse(
        seller_id=str(seller["_id"]),
        user_id=user_id,
        shop_name=seller.get("shop_name", ""),
        seller_category=seller.get("seller_category", ""),
        verification_status=seller.get("verification_status", "pending"),
        is_verified=is_verified,
        cnic_verified=user.get("cnic_verified", False),
        phone_verified=user.get("phone_verified", False),
        biometric_verified=biometric_verified,
        seller_name=user.get("name", ""),
        city=user.get("city"),
        member_since=user.get("created_at"),
        total_listings=total_listings,
        total_views=total_views,
    )
