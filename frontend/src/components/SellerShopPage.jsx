import { useEffect, useState } from 'react';
import { api } from '../api';

/**
 * SellerShopPage — Public seller shop profile.
 *
 * Security notes (frontend):
 * - Only data explicitly returned by GET /sellers/shop/{user_id} is displayed.
 * - CNIC number, document URLs, biometric scores, rejection reasons are NEVER
 *   sent by the backend public endpoint and therefore never rendered here.
 * - seller_id passed in as a prop — never constructed from user input.
 * - Contact/chat requires authentication (enforced by backend chat endpoint).
 */
export default function SellerShopPage({ sellerId, onBack, onViewListing, onStartChat, currentUser, addToast }) {
  const [profile, setProfile] = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sellerId) return;
    loadShop();
  }, [sellerId]);

  const loadShop = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/sellers/shop/${sellerId}`);
      setProfile(res.data);
      loadListings(sellerId);
    } catch (e) {
      const msg = e.response?.data?.detail || 'Could not load shop profile.';
      setError(typeof msg === 'string' ? msg : 'Could not load shop profile.');
    } finally {
      setLoading(false);
    }
  };

  const loadListings = async (uid) => {
    setListingsLoading(true);
    try {
      const res = await api.get('/listings/', { params: { seller_id: uid, ad_status: 'active' } });
      setListings(res.data);
    } catch {
      setListings([]);
    } finally {
      setListingsLoading(false);
    }
  };

  const formatPrice = (price) => {
    if (!price && price !== 0) return 'N/A';
    if (price >= 10000000) return `Rs ${(price / 10000000).toFixed(1)} Cr`;
    if (price >= 100000) return `Rs ${(price / 100000).toFixed(1)} Lac`;
    return `Rs ${price.toLocaleString()}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    return new Date(dateStr).toLocaleDateString('en-PK', { year: 'numeric', month: 'long' });
  };

  const handleChatClick = () => {
    if (!currentUser) {
      addToast('Please log in to chat with the seller.', 'error');
      return;
    }
    if (currentUser._id === sellerId || currentUser.id === sellerId) {
      addToast('You cannot chat with yourself.', 'error');
      return;
    }
    onStartChat && onStartChat(sellerId, profile?.seller_name);
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 20px' }}>
        <i className="fas fa-spinner fa-spin" style={{ fontSize: '2rem', color: 'var(--primary)' }}></i>
        <p style={{ marginTop: 12, color: 'var(--text-secondary)' }}>Loading shop profile...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 20px' }}>
        <i className="fas fa-store-slash" style={{ fontSize: '3rem', color: 'var(--gray)' }}></i>
        <p style={{ marginTop: 12, color: 'var(--text-secondary)' }}>{error}</p>
        <button className="btn btn-outline" onClick={onBack} style={{ marginTop: 16 }}>
          <i className="fas fa-arrow-left"></i> Go Back
        </button>
      </div>
    );
  }

  if (!profile) return null;

  const verificationColor = profile.is_verified ? '#16a34a' : profile.verification_status === 'pending' ? '#d97706' : '#dc2626';
  const verificationLabel = profile.is_verified ? 'Verified Seller' : profile.verification_status === 'pending' ? 'Pending Verification' : 'Unverified';
  const verificationIcon = profile.is_verified ? 'fa-shield-alt' : profile.verification_status === 'pending' ? 'fa-clock' : 'fa-exclamation-triangle';

  return (
    <div className="seller-shop-page">

      {/* Back button */}
      <button className="btn btn-outline" onClick={onBack} style={{ marginBottom: 20 }}>
        <i className="fas fa-arrow-left"></i> Back
      </button>

      {/* ── Shop Header Card ── */}
      <div className="shop-header-card">
        <div className="shop-avatar">
          {profile.seller_name?.slice(0, 2).toUpperCase() || 'TS'}
        </div>

        <div className="shop-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 className="shop-name">{profile.shop_name}</h2>
            <span className="shop-verification-badge" style={{ background: verificationColor }}>
              <i className={`fas ${verificationIcon}`}></i> {verificationLabel}
            </span>
          </div>

          <p className="shop-owner">
            <i className="fas fa-user"></i> {profile.seller_name}
            {profile.seller_category && (
              <span className="shop-category-tag">{profile.seller_category}</span>
            )}
          </p>

          {profile.city && (
            <p className="shop-location">
              <i className="fas fa-map-marker-alt"></i> {profile.city}
            </p>
          )}

          <p className="shop-member-since">
            <i className="fas fa-calendar-alt"></i> Member since {formatDate(profile.member_since)}
          </p>
        </div>

        {/* Contact Button — requires login, enforced by backend */}
        <div className="shop-contact-actions">
          <button className="btn btn-primary" onClick={handleChatClick}>
            <i className="fas fa-comment-dots"></i> Chat with Seller
          </button>
        </div>
      </div>

      {/* ── Trust & Security Badges ── */}
      <div className="shop-trust-section">
        <h3 className="section-title">
          <i className="fas fa-shield-alt"></i> Trust & Verification
        </h3>
        <div className="trust-badges-grid">
          <div className={`trust-badge ${profile.is_verified ? 'badge-verified' : 'badge-unverified'}`}>
            <i className="fas fa-store"></i>
            <span>Shop</span>
            <small>{profile.is_verified ? 'Approved' : 'Pending'}</small>
          </div>

          <div className={`trust-badge ${profile.cnic_verified ? 'badge-verified' : 'badge-unverified'}`}>
            <i className="fas fa-id-card"></i>
            <span>CNIC</span>
            <small>{profile.cnic_verified ? 'Verified' : 'Not Verified'}</small>
          </div>

          <div className={`trust-badge ${profile.phone_verified ? 'badge-verified' : 'badge-unverified'}`}>
            <i className="fas fa-phone-alt"></i>
            <span>Phone</span>
            <small>{profile.phone_verified ? 'Verified' : 'Not Verified'}</small>
          </div>

          <div className={`trust-badge ${profile.biometric_verified ? 'badge-verified' : 'badge-unverified'}`}>
            <i className="fas fa-fingerprint"></i>
            <span>Biometric</span>
            <small>{profile.biometric_verified ? 'Matched' : 'Not Matched'}</small>
          </div>
        </div>

        {/* Security warning if seller is not verified */}
        {!profile.is_verified && (
          <div className="shop-warning-banner">
            <i className="fas fa-exclamation-triangle"></i>
            <span>
              This seller's shop is <strong>not yet approved</strong> by TrustSell admin. 
              Proceed with caution and avoid advance payments.
            </span>
          </div>
        )}
      </div>

      {/* ── Seller Stats ── */}
      <div className="shop-stats-row">
        <div className="shop-stat-card">
          <i className="fas fa-list-alt"></i>
          <span className="stat-number">{profile.total_listings}</span>
          <span className="stat-label">Active Listings</span>
        </div>
        <div className="shop-stat-card">
          <i className="fas fa-eye"></i>
          <span className="stat-number">{profile.total_views.toLocaleString()}</span>
          <span className="stat-label">Total Views</span>
        </div>
        <div className="shop-stat-card">
          <i className="fas fa-tag"></i>
          <span className="stat-number">{profile.seller_category}</span>
          <span className="stat-label">Seller Type</span>
        </div>
      </div>

      {/* ── Shop Listings ── */}
      <div className="shop-listings-section">
        <h3 className="section-title">
          <i className="fas fa-th-large"></i> Listings by {profile.shop_name}
        </h3>

        {listingsLoading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>
            <i className="fas fa-spinner fa-spin" style={{ fontSize: '1.5rem', color: 'var(--primary)' }}></i>
          </div>
        ) : listings.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
            <i className="fas fa-box-open" style={{ fontSize: '2.5rem', opacity: 0.4 }}></i>
            <p style={{ marginTop: 12 }}>No active listings from this seller.</p>
          </div>
        ) : (
          <div className="ads-grid">
            {listings.map((listing) => (
              <div
                key={listing._id}
                className="ad-card"
                onClick={() => onViewListing && onViewListing(listing)}
                style={{ cursor: 'pointer' }}
              >
                <div className="ad-image-container">
                  {listing.images && listing.images.length > 0 ? (
                    <img
                      src={listing.images[0].startsWith('http') ? listing.images[0] : `/${listing.images[0]}`}
                      alt={listing.title}
                      className="ad-image"
                      onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=500&q=80'; }}
                    />
                  ) : (
                    <div className="ad-image-placeholder">
                      <i className="fas fa-image"></i>
                    </div>
                  )}
                  <div className="ad-category-badge">{listing.category}</div>
                </div>

                <div className="ad-content">
                  <h3 className="ad-title">{listing.title}</h3>
                  <div className="ad-price">{formatPrice(listing.price)}</div>
                  <div className="ad-meta">
                    <span><i className="fas fa-map-marker-alt"></i> {listing.location}</span>
                    <span><i className="fas fa-eye"></i> {listing.views || 0}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
