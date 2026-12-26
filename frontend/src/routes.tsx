import { Route, Routes } from 'react-router-dom';
import { AdminRoute } from './auth/AdminRoute';
import { GuestRoute, ProtectedRoute } from './auth/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { Account } from './pages/Account';
import { AdminCommodities } from './pages/AdminCommodities';
import { AdminLocations } from './pages/AdminLocations';
import { AdminUsers } from './pages/AdminUsers';
import { AdminTaps } from './pages/AdminTaps';
import { AdminFeedback } from './pages/AdminFeedback';
import { EnquiryDetail } from './pages/EnquiryDetail';
import { Enquiries } from './pages/Enquiries';
import { Feedback } from './pages/Feedback';
import { Home } from './pages/Home';
import { ListingDetail } from './pages/ListingDetail';
import { Login } from './pages/Login';
import { MarketplaceListing } from './pages/MarketplaceListing';
import { MarketplaceRequirement } from './pages/MarketplaceRequirement';
import { MyRequirements } from './pages/MyRequirements';
import { PostRequirement } from './pages/PostRequirement';
import { RequirementDetail } from './pages/RequirementDetail';
import { Seller } from './pages/Seller';
import { MyBusiness } from './pages/MyBusiness';
import { Marketplace } from './pages/Marketplace';
import { NotFound } from './pages/NotFound';
import { MyListings } from './pages/MyListings';
import { PostStock } from './pages/PostStock';
import { Register } from './pages/Register';

// All pages of the website. Every page is shown inside AppLayout.
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Home />} />
        <Route path="marketplace" element={<Marketplace />} />
        <Route path="marketplace/requirements/:id" element={<MarketplaceRequirement />} />
        <Route path="marketplace/:id" element={<MarketplaceListing />} />
        <Route path="sellers/:id" element={<Seller />} />
        <Route element={<GuestRoute />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route path="account" element={<Account />} />
          <Route path="business" element={<MyBusiness />} />
          <Route path="listings" element={<MyListings />} />
          <Route path="listings/new" element={<PostStock />} />
          <Route path="listings/:id" element={<ListingDetail />} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="enquiries" element={<Enquiries />} />
          <Route path="enquiries/:id" element={<EnquiryDetail />} />
          <Route path="requirements" element={<MyRequirements />} />
          <Route path="requirements/new" element={<PostRequirement />} />
          <Route path="requirements/:id" element={<RequirementDetail />} />
          <Route element={<AdminRoute />}>
            <Route path="admin/users" element={<AdminUsers />} />
            <Route path="admin/feedback" element={<AdminFeedback />} />
            <Route path="admin/taps" element={<AdminTaps />} />
            <Route path="admin/locations" element={<AdminLocations />} />
            <Route path="admin/commodities" element={<AdminCommodities />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
