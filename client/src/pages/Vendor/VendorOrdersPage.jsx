import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { 
  ShoppingBag, 
  Clock, 
  MapPin, 
  Phone, 
  CheckCircle2, 
  Users, 
  UserCheck, 
  ArrowRight, 
  AlertCircle, 
  X, 
  Search, 
  Filter, 
  Zap, 
  ChevronRight,
  Receipt,
  Bike
} from 'lucide-react';
import { useVendor } from '../../context/VendorContext';

export default function VendorOrdersPage() {
  const { orders, deliveryBoys, assignDeliveryBoy, updateOrderStatus } = useVendor();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState('pending');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Assignment Modal
  const [selectedOrderForAssignment, setSelectedOrderForAssignment] = useState(null);
  const [selectedDeliveryBoyId, setSelectedDeliveryBoyId] = useState('');

  useEffect(() => {
    const orderIdParam = searchParams.get('orderId');
    if (orderIdParam) {
      const matched = orders.find(o => o.id === orderIdParam);
      if (matched) {
        setSelectedOrderForAssignment(matched);
      }
    }
  }, [searchParams, orders]);

  const handleOpenAssign = (order) => {
    setSelectedOrderForAssignment(order);
    setSelectedDeliveryBoyId(order.assignedDeliveryBoyId || '');
  };

  const handleConfirmAssignment = (e) => {
    e.preventDefault();
    if (selectedOrderForAssignment && selectedDeliveryBoyId) {
      assignDeliveryBoy(selectedOrderForAssignment.id, selectedDeliveryBoyId);
      if (activeTab !== 'pet_van' && activeTab !== 'vet_clinic') {
        setActiveTab('assigned');
      }
      setSelectedOrderForAssignment(null);
    }
  };

  const handleStatusChange = async (orderId, nextStatus) => {
    await updateOrderStatus(orderId, nextStatus);
    if (activeTab === 'pet_van' || activeTab === 'vet_clinic') {
      return;
    }
    const low = String(nextStatus || '').toLowerCase();
    if (low === 'confirmed') setActiveTab('confirmed');
    else if (low === 'cancelled') setActiveTab('cancelled');
    else if (low === 'delivered') setActiveTab('completed');
  };

  // Allow all available Delivery Fleet staff to handle store deliveries & Mobile Pet Van trips
  const getEligibleStaff = () => deliveryBoys;

  const ASSIGNED_STATUSES = [
    'assigned_rider',
    'rider assigned',
    'accepted',
    'picked_up',
    'out_for_delivery',
    'out for delivery',
    'arrived'
  ];
  const DELIVERED_STATUSES = ['delivered', 'completed'];
  const CANCELLED_STATUSES = ['cancelled', 'rejected'];
  const PENDING_RAW_STATUSES = ['', 'placed', 'pending', 'new'];

  const getRawStatus = (o) => String(o?.rawStatus || o?.orderStatus || o?.status || '').toLowerCase();

  const isVanOrderWeb = (o) =>
    Boolean(o?.isVanOrder || /^VAN-/i.test(String(o?.id || o?.orderNumber || '')) || /pet van/i.test(String(o?.serviceCategory || '')));

  const isVetOrderWeb = (o) => {
    if (isVanOrderWeb(o)) return false;
    const typeStr = String(o?.orderType || '').toLowerCase();
    const catStr = String(o?.serviceCategory || '').toLowerCase();
    if (typeStr === 'vet_consultation' || typeStr === 'clinic_visit') return true;
    if (/vet|clinic|doctor|vaccin|consult/i.test(catStr)) return true;
    return (
      Array.isArray(o?.items) &&
      o.items.some((it) => /vet|clinic|doctor|vaccin/i.test(String(it?.name || it?.title || '')))
    );
  };

  const isOrderAssigned = (o, raw) => {
    if (CANCELLED_STATUSES.includes(raw) || DELIVERED_STATUSES.includes(raw)) return false;
    if (ASSIGNED_STATUSES.includes(raw)) return true;
    return Boolean(o?.riderId || o?.assignedDeliveryBoyId);
  };

  const getOrderGroup = (o) => {
    const raw = getRawStatus(o);
    if (CANCELLED_STATUSES.includes(raw)) return 'cancelled';
    if (DELIVERED_STATUSES.includes(raw)) return 'completed';
    if (isOrderAssigned(o, raw)) return 'assigned';
    if (PENDING_RAW_STATUSES.includes(raw)) return 'pending';
    return 'confirmed';
  };

  const tabCounts = {
    pending: orders.filter((o) => !isVanOrderWeb(o) && !isVetOrderWeb(o) && getOrderGroup(o) === 'pending').length,
    confirmed: orders.filter((o) => !isVanOrderWeb(o) && !isVetOrderWeb(o) && getOrderGroup(o) === 'confirmed').length,
    assigned: orders.filter((o) => !isVanOrderWeb(o) && !isVetOrderWeb(o) && getOrderGroup(o) === 'assigned').length,
    completed: orders.filter((o) => !isVanOrderWeb(o) && !isVetOrderWeb(o) && getOrderGroup(o) === 'completed').length,
    cancelled: orders.filter((o) => !isVanOrderWeb(o) && !isVetOrderWeb(o) && getOrderGroup(o) === 'cancelled').length,
    pet_van: orders.filter((o) => isVanOrderWeb(o)).length,
    vet_clinic: orders.filter((o) => isVetOrderWeb(o)).length
  };

  const filteredOrders = orders.filter(o => {
    const isVan = isVanOrderWeb(o);
    const isVet = isVetOrderWeb(o);
    let matchesTab = false;
    if (activeTab === 'pet_van') {
      matchesTab = isVan;
    } else if (activeTab === 'vet_clinic') {
      matchesTab = isVet;
    } else {
      matchesTab = !isVan && !isVet && getOrderGroup(o) === activeTab;
    }
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      String(o.id || '').toLowerCase().includes(q) ||
      String(o.orderNumber || '').toLowerCase().includes(q) ||
      String(o.customerName || '').toLowerCase().includes(q) ||
      String(o.customerPhone || '').includes(q) ||
      String(o.serviceName || '').toLowerCase().includes(q);
    return matchesTab && matchesSearch;
  });

  const availableBoys = deliveryBoys.filter(b => b.status === 'available');

  return (
    <div className="space-y-6">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading font-black text-xl sm:text-2xl text-slate-900 tracking-tight">
            Order Fulfillment
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Confirm pending orders and assign them to your delivery fleet
          </p>
        </div>

        <div className="flex items-center gap-2 bg-emerald-50 text-emerald-800 border border-emerald-200 px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 self-start sm:self-center">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>{availableBoys.length} Staff / Riders Available</span>
        </div>
      </div>

      {/* Status Filter Tabs & Search */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {[
            { id: 'pending', label: 'Pending Orders' },
            { id: 'confirmed', label: 'Confirmed Orders' },
            { id: 'assigned', label: 'Assigned Orders' },
            { id: 'completed', label: 'Completed Orders' },
            { id: 'cancelled', label: 'Cancelled Orders' },
            { id: 'pet_van', label: 'Pet Van Bookings' },
            { id: 'vet_clinic', label: 'Vet Clinic Bookings' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {tabCounts[tab.id] > 0 && (
                <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                  activeTab === tab.id ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 text-slate-700'
                }`}>
                  {tabCounts[tab.id]}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by ID, customer name, service type or phone number..."
            className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm focus:outline-none focus:border-amber-400"
          />
        </div>
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {filteredOrders.map(order => {
          const assignedBoy = deliveryBoys.find(b => b.id === order.assignedDeliveryBoyId);
          const raw = getRawStatus(order);
          const isPending = PENDING_RAW_STATUSES.includes(raw);
          const isCancelled = CANCELLED_STATUSES.includes(raw);
          const isDelivered = DELIVERED_STATUSES.includes(raw);
          const isAssigned = isOrderAssigned(order, raw);
          const isVanOrder = isVanOrderWeb(order);
          const isVetClinic = isVetOrderWeb(order);
          const isHomeService = order.orderType === 'home_service' || isVanOrder;
          const isClinicVisit = order.orderType === 'clinic_visit' || isVetClinic;
          const isBoarding = Boolean(
            order.boardingDetails?.slotId ||
              order.boardingDetails?.roomType ||
              order.orderType === 'pet_boarding'
          );
          const needsBoardingCheckout = isBoarding && !order.boardingDetails?.checkedOut && !isDelivered && !isCancelled;

          const badgeClass = isCancelled
            ? 'bg-rose-100 text-rose-700 border-rose-200'
            : isDelivered
            ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
            : isAssigned
            ? 'bg-blue-100 text-blue-700 border-blue-200'
            : raw === 'confirmed'
            ? 'bg-amber-100 text-amber-700 border-amber-200'
            : 'bg-orange-100 text-orange-700 border-orange-200';
          const badgeLabel =
            isDelivered && isVanOrder
              ? 'Service Completed'
              : isDelivered && isVetClinic
              ? 'Visit Completed'
              : isCancelled
              ? 'Cancelled'
              : isDelivered
              ? 'Delivered'
              : order.status || 'Pending';

          return (
            <div 
              key={order.id}
              className={`bg-white rounded-3xl border shadow-xs hover:border-amber-300 transition-all p-4 sm:p-6 space-y-4 ${
                isHomeService ? 'border-amber-200 bg-amber-50/10' : isClinicVisit ? 'border-blue-200 bg-blue-50/10' : 'border-slate-200/90'
              }`}
            >
              
              {/* Top Row: ID, Service Badge, Status, Amount */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-black text-slate-900 text-sm sm:text-base">
                    {order.orderNumber || order.id}
                  </span>

                  {/* Order / Booking Type Badge */}
                  {isVanOrder && (
                    <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <span>🚐 Mobile Pet Van</span>
                    </span>
                  )}
                  {!isVanOrder && isVetClinic && (
                    <span className="bg-blue-100 text-blue-900 border border-blue-300 text-[10px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <span>🏥 Vet Clinic</span>
                    </span>
                  )}
                  {!isVanOrder && !isVetClinic && (
                    <span className="bg-slate-100 text-slate-800 border border-slate-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                      📦 Product Order
                    </span>
                  )}

                  <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${badgeClass}`}>
                    {badgeLabel}
                  </span>
                  
                  {order.scheduledSlot && order.scheduledSlot !== 'Instant 15-Min Delivery' && (
                    <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-lg flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {order.scheduledSlot}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="font-black text-slate-900 text-base sm:text-lg">
                      ₹{order.totalAmount}
                    </span>
                    <span className="text-[10px] text-slate-400 block font-medium">
                      {order.orderTime ? `${order.orderTime} • ` : ''}{order.paymentMethod || 'ONLINE'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Middle Row: Customer Info & Ordered Items / Pet Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                
                {/* Customer Details */}
                <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-900 text-xs sm:text-sm block">{order.customerName}</span>
                      {order.petName && (
                        <span className="text-[11px] font-bold text-amber-700">Pet: {order.petName}</span>
                      )}
                    </div>
                    <a 
                      href={`tel:${order.customerPhone}`} 
                      className="text-[11px] font-bold text-emerald-600 hover:underline flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-slate-200 shadow-2xs"
                    >
                      <Phone className="w-3 h-3" />
                      <span>{order.customerPhone}</span>
                    </a>
                  </div>
                  
                  <p className="text-slate-600 text-[11px] flex items-start gap-1 pt-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{order.customerAddress}</span>
                  </p>
                  {order.notes && (
                    <p className="text-[10px] text-amber-800 bg-amber-50 px-2 py-1 rounded-md font-medium mt-1">
                      Instructions: {order.notes}
                    </p>
                  )}
                </div>

                {/* Ordered Items or Booked Service */}
                <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100 space-y-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    {isVanOrder ? 'Mobile Pet Van Service' : isVetClinic ? 'Vet Clinic Appointment' : `Ordered Products (${(order.items || []).length})`}
                  </span>
                  <div className="space-y-1">
                    {(order.items || []).map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800">
                          <strong className="text-slate-900 font-bold">{item.quantity || item.qty || 1}x</strong> {item.name}
                        </span>
                        <span className="font-bold text-slate-900">₹{Number(item.price || 0) * Number(item.quantity || item.qty || 1)}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>

              {/* Bottom Row: Exact Partner App Order Workflow & Actions */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                {!isVetClinic && (assignedBoy || order.riderName) && (
                  <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                    <div className="flex items-center gap-2.5">
                      {assignedBoy?.avatar && (
                        <img src={assignedBoy.avatar} alt={assignedBoy.name} className="w-6 h-6 rounded-full object-cover" />
                      )}
                      <div className="text-xs">
                        <span className="font-bold text-slate-900">Rider: {assignedBoy?.name || order.riderName}</span>
                        {(assignedBoy?.phone || order.riderPhone) && (
                          <span className="text-[11px] text-slate-600 ml-1">({assignedBoy?.phone || order.riderPhone})</span>
                        )}
                      </div>
                    </div>
                    {!isDelivered && !isCancelled && (
                      <button
                        onClick={() => handleOpenAssign(order)}
                        className="text-[10px] font-bold text-amber-800 hover:underline bg-amber-100 px-2.5 py-1 rounded-lg"
                      >
                        Re-assign
                      </button>
                    )}
                  </div>
                )}

                {isAssigned && !isDelivered && (
                  <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-800 px-3.5 py-2.5 rounded-xl text-xs font-bold">
                    <Zap className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>
                      {raw === 'arrived'
                        ? isVanOrder
                          ? 'Captain arrived at customer location for PetVan service'
                          : 'Rider arrived at customer location'
                        : raw === 'out_for_delivery' || raw === 'picked_up'
                        ? isVanOrder
                          ? 'Mobile Pet Van on the way to customer'
                          : 'Rider picked up & out for delivery'
                        : raw === 'accepted'
                        ? isVanOrder
                          ? 'Captain accepted PetVan service'
                          : 'Rider accepted order'
                        : isVanOrder
                        ? 'Assigned PetVan to captain • waiting for accept'
                        : 'Assigned to rider • waiting for accept'}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {isPending && (
                    <button
                      onClick={() => handleStatusChange(order.id, 'confirmed')}
                      className="flex-1 min-w-[180px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isVetClinic ? 'Confirm Appointment' : 'Confirm Order'}</span>
                    </button>
                  )}

                  {!isPending && !isAssigned && !isDelivered && !isCancelled && !isVetClinic && (
                    <button
                      onClick={() => handleOpenAssign(order)}
                      className="flex-1 min-w-[200px] py-2.5 px-4 bg-[#FFB703] hover:bg-[#E5A015] text-slate-950 font-black text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5"
                    >
                      <Bike className="w-4 h-4" />
                      <span>{isVanOrder ? 'Assign Delivery Fleet (Mobile Pet Van)' : 'Assign Order to Delivery Fleet'}</span>
                    </button>
                  )}

                  {isVetClinic && !isPending && !isDelivered && !isCancelled && (
                    <button
                      onClick={() => handleStatusChange(order.id, 'Delivered')}
                      className="flex-1 min-w-[180px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Mark Visit Completed</span>
                    </button>
                  )}

                  {needsBoardingCheckout && (
                    <button
                      onClick={() => handleStatusChange(order.id, 'Delivered')}
                      className="flex-1 min-w-[180px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Check Out Pet & Free Slot</span>
                    </button>
                  )}

                  {!isDelivered && !isCancelled && (
                    <button
                      onClick={() => {
                        if (window.confirm(`Are you sure you want to cancel order ${order.orderNumber || order.id}?`)) {
                          handleStatusChange(order.id, 'cancelled');
                        }
                      }}
                      className="py-2.5 px-4 bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5"
                    >
                      <X className="w-4 h-4" />
                      <span>Cancel Order</span>
                    </button>
                  )}
                </div>

                {isCancelled ? (
                  <div className="flex items-center justify-center gap-1.5 bg-red-50 border border-red-200 text-red-700 py-2 rounded-xl text-xs font-extrabold">
                    <AlertCircle className="w-4 h-4" />
                    <span>Order Cancelled</span>
                  </div>
                ) : isDelivered && (
                  <div className="flex items-center justify-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 py-2 rounded-xl text-xs font-extrabold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isVanOrder
                        ? 'PetVan Service Completed'
                        : isVetClinic
                        ? 'Appointment Completed'
                        : 'Delivered & Completed'}
                    </span>
                  </div>
                )}
              </div>

            </div>
          );
        })}

        {filteredOrders.length === 0 && (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-400">
            <ShoppingBag className="w-10 h-10 mx-auto mb-2.5 text-slate-300 stroke-[1.5]" />
            <p className="font-bold text-slate-700 text-sm">No store orders or bookings found</p>
            <p className="text-xs text-slate-400 mt-1">When pet parents place orders or schedule appointments with your store, they will stream in here in real time.</p>
          </div>
        )}
      </div>

      {/* Assign Delivery Boy / Staff Modal */}
      {selectedOrderForAssignment && createPortal(
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md max-h-[92vh] sm:max-h-[85vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-in slide-in-from-bottom duration-300">
            
            {/* Mobile Grab Bar */}
            <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto my-2 sm:hidden shrink-0" />

            {/* Modal Header */}
            <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-500 text-slate-950 flex items-center justify-center font-bold shrink-0 shadow-xs">
                  {selectedOrderForAssignment.orderType === 'home_service' ? '🏡' : selectedOrderForAssignment.orderType === 'clinic_visit' ? '🏥' : <Bike className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <h3 className="font-heading font-black text-sm sm:text-base text-slate-900 truncate">
                    {selectedOrderForAssignment.orderType === 'home_service' ? 'Assign Home Groomer / Vet' : selectedOrderForAssignment.orderType === 'clinic_visit' ? 'Assign In-Clinic Doctor / Room' : 'Assign Delivery Partner'}
                  </h3>
                  <p className="text-[10px] sm:text-[11px] text-slate-400 font-mono">
                    ID: {selectedOrderForAssignment.id} • {selectedOrderForAssignment.petName || `₹${selectedOrderForAssignment.totalAmount}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedOrderForAssignment(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors shrink-0"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleConfirmAssignment} className="flex flex-col min-h-0 flex-1">
              <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain flex-1 space-y-4 text-xs">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 space-y-1">
                  <p className="font-bold text-slate-900">
                    {selectedOrderForAssignment.orderType === 'home_service' ? 'Service Destination Residence:' : 'Delivery / Destination:'}
                  </p>
                  <p className="text-slate-600 text-[11px] leading-relaxed">{selectedOrderForAssignment.customerAddress}</p>
                  {selectedOrderForAssignment.scheduledSlot && (
                    <p className="text-[10px] font-bold text-amber-700 mt-1">Scheduled Slot: {selectedOrderForAssignment.scheduledSlot}</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-2">
                    Select Staff Member based on Role & Availability *
                  </label>

                  {/* Role-scope info banner */}
                  {selectedOrderForAssignment.orderType === 'product_delivery' && (
                    <div className="mb-3 bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-800 font-medium space-y-1">
                      <p className="font-bold">📦 Product Delivery — Only Delivery Riders shown</p>
                      {selectedOrderForAssignment.paymentMethod?.toLowerCase().includes('cod') || selectedOrderForAssignment.paymentStatus === 'Pending Payment' ? (
                        <p>⚠️ <strong>COD Order</strong> — selected rider must collect <strong>₹{selectedOrderForAssignment.totalAmount}</strong> from customer</p>
                      ) : (
                        <p>✅ Prepaid order — no cash collection required from customer</p>
                      )}
                    </div>
                  )}
                  {selectedOrderForAssignment.orderType === 'home_service' && (
                    <div className="mb-3 bg-purple-50 border border-purple-200 rounded-xl p-3 text-[11px] text-purple-800 font-medium">
                      <p className="font-bold">🏠 At-Home Service — Only Home Groomers & Mobile Vets shown</p>
                      <p className="mt-0.5">Service staff will visit the customer's home. No COD collection needed.</p>
                    </div>
                  )}

                  <div className="space-y-2 max-h-56 sm:max-h-60 overflow-y-auto pr-1">
                    {getEligibleStaff(selectedOrderForAssignment).length === 0 && (
                      <div className="text-center py-6 text-slate-400">
                        <p className="font-bold text-sm">No eligible staff available</p>
                        <p className="text-xs mt-1">
                          {selectedOrderForAssignment.orderType === 'home_service'
                            ? 'Add a Home Groomer or Mobile Vet in your Delivery Team page'
                            : 'Add a Delivery Rider in your Delivery Team page'}
                        </p>
                      </div>
                    )}
                    {getEligibleStaff(selectedOrderForAssignment).map(boy => {
                      const isAvail = boy.status === 'available';
                      const isSelected = selectedDeliveryBoyId === boy.id;

                      return (
                        <div
                          key={boy.id}
                          onClick={() => setSelectedDeliveryBoyId(boy.id)}
                          className={`p-3 rounded-2xl border flex items-center justify-between cursor-pointer transition-all ${
                            isSelected
                              ? 'border-amber-500 bg-amber-50/80 ring-2 ring-amber-300 shadow-2xs'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <img src={boy.avatar} alt={boy.name} className="w-9 h-9 rounded-full object-cover border border-amber-300" />
                            <div>
                              <p className="font-bold text-slate-900 text-xs">{boy.name}</p>
                              <p className="text-[10px] text-amber-700 font-bold">{boy.roleTitle || boy.vehicleType}</p>
                              <p className="text-[9px] text-slate-400">{boy.vehicleNumber}</p>
                              {boy.email && (
                                <p className="text-[9px] text-indigo-600 font-bold flex items-center gap-0.5 mt-0.5">
                                  <UserCheck className="w-2.5 h-2.5" /> Portal Access • {boy.email}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isAvail ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${isAvail ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                              {isAvail ? 'Available' : boy.status === 'busy' ? 'On Duty' : 'Offline'}
                            </span>
                            <span className="text-[10px] text-slate-400 block mt-0.5 font-medium">
                              {boy.totalDeliveries} done • ★ {boy.rating}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sticky Action Footer */}
              <div className="px-5 sm:px-6 py-3.5 sm:py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedOrderForAssignment(null)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-xl border border-slate-200 transition-colors text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedDeliveryBoyId}
                  className="flex-1 sm:flex-initial px-5 py-2.5 bg-[#FFB703] hover:bg-[#E5A015] disabled:opacity-50 text-slate-950 font-black rounded-xl shadow-xs transition-all active:scale-95 text-xs text-center"
                >
                  {selectedOrderForAssignment.orderType === 'home_service' ? 'Confirm & Dispatch Staff' : 'Confirm Assignment'}
                </button>
              </div>

            </form>

          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
