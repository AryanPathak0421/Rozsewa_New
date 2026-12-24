import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, MapPin, IndianRupee, Clock, Check, X, ShieldAlert, Volume2 } from 'lucide-react';
import API from '@/lib/api';
import { requestWhen } from '@/lib/bookingText';
import { jobMoney, rupees } from '@/lib/jobMoney';
import { useToast } from '@/components/ui/use-toast';
import { useSocket } from '@/context/SocketContext';
import { useAuth } from '@/context/AuthContext';
import { useScrollLock } from '@/lib/scrollLock';


const IncomingRequestModal = ({ request, onAction }) => {
    useScrollLock(true);
    const { toast } = useToast();

    const { socket, playAlarmSound, stopAlarmSound, alarmSoundPlaying } = useSocket();
    const { user } = useAuth();

    const [isScheduling, setIsScheduling] = useState(false);
    const [scheduleDate, setScheduleDate] = useState('');
    const [scheduleTime, setScheduleTime] = useState('');
    const [scheduleMessage, setScheduleMessage] = useState('');
    const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);

    // Counter Offer state
    const [isCountering, setIsCountering] = useState(false);
    const [counterAmount, setCounterAmount] = useState('');
    const [isSubmittingCounter, setIsSubmittingCounter] = useState(false);

    const totalFixedPrice = request.originalFixedPrice || request.amount || 0;
    const totalCustomerOffer = request.customerOffer || request.amount || 0;
    // The offer and the counter are both a base service price (night charge,
    // GST and platform fee are added on top by the server), so the range is
    // the customer's offer up to the original service price — no extra
    // charges are subtracted here or added to what is sent.
    const baseCustomerOffer = Math.max(0, totalCustomerOffer);
    const baseFixedPrice = Math.max(0, totalCustomerOffer + (request.bargainDiscount || 0));

    const nightCharge = request.extraCharges?.find(c => c.item && c.item.includes('Night Charge'));
    const travelChargeAmount = request.travelAmount || 0;
    const taxesAndFees = request.taxesAndFees || 0;
    const nightChargeAmount = nightCharge ? (nightCharge.amount || 0) : 0;
    // Coins are listed inside discountAmount, but RozSewa pays the partner for them.
    const totalDiscount = Math.max(0, (request.discountAmount || 0) - (request.coinDiscount || 0));
    const { left, fromWallet, byRozSewa, value: jobValue } = jobMoney(request);
    // The service price before any discount: every line below adds up to the total.
    const basePrice = Math.max(0, jobValue + totalDiscount - travelChargeAmount - nightChargeAmount - taxesAndFees);

    const notificationRef = useRef(null);

    useEffect(() => {
        // Sound playing has been disabled per user request to let Flutter handle it

        if ('Notification' in window && Notification.permission === 'granted') {
            try {
                notificationRef.current = new Notification("RozSewa - New Booking Request!", {
                    body: `New request for ${request.serviceName}\nDistance: ${request.address}\nTap to view details.`,
                    requireInteraction: true,
                    vibrate: [200, 100, 200, 100, 200, 100, 200]
                });

                notificationRef.current.onclick = () => {
                    window.focus();
                };
            } catch (err) {
                console.log("Notification API error:", err);
            }
        }

        return () => {
            if (notificationRef.current && typeof notificationRef.current.close === 'function') {
                notificationRef.current.close();
            }
        };
    }, [request, alarmSoundPlaying]);

    // One accept at a time: a double tap would send it twice.
    const acceptingRef = useRef(false);
    const handleAccept = async (decision = null) => {
        if (acceptingRef.current) return;
        acceptingRef.current = true;
        try {
            const payload = { status: 'confirmed' };
            if (decision && typeof decision === 'string') {
                payload.offerDecision = decision;
            }
            const { data } = await API.patch(`/bookings/${request.bookingId}/status`, payload);
            toast({ title: "Booking Accepted!", variant: "default" });
            stopAlarmSound();
            // Confirmed: its chat with the customer opens next.
            onAction('accepted', { bookingId: request.bookingId, openChat: (data?.status || 'confirmed') === 'confirmed' });
        } catch (err) {
            acceptingRef.current = false;
            toast({
                title: err.response?.status === 409 ? "Booking Taken" : "Failed to accept booking",
                description: err.response?.data?.message || "Something went wrong.",
                variant: err.response?.status === 409 ? "default" : "destructive"
            });
            if (err.response?.status === 409 || err.response?.status === 401) {
                stopAlarmSound();
                sessionStorage.removeItem('activeRequest');
                onAction('taken');
            }
        }
    };

    const handleCounterSubmit = async () => {
        const amt = Number(counterAmount);
        if (!amt || isNaN(amt) || amt <= 0) {
            toast({ title: "Validation Error", description: "Please enter a valid positive amount.", variant: "destructive" });
            return;
        }
        if (amt <= baseCustomerOffer) {
            toast({ title: "Validation Error", description: `Counter offer must be greater than customer's offer of ₹${baseCustomerOffer}.`, variant: "destructive" });
            return;
        }
        if (amt > baseFixedPrice) {
            toast({ title: "Validation Error", description: `Counter offer cannot exceed original fixed price of ₹${baseFixedPrice}.`, variant: "destructive" });
            return;
        }

        setIsSubmittingCounter(true);
        try {
            await API.patch(`/bookings/${request.bookingId}/status`, {
                status: 'pending',
                offerDecision: 'counter',
                counterAmount: amt
            });
            toast({ title: "Counter Offer Sent!", description: `Proposed ₹${amt} to the customer.`, variant: "default" });

            stopAlarmSound();
            sessionStorage.removeItem('activeRequest');
            onAction('countered');
        } catch (err) {
            toast({
                title: err.response?.status === 409 ? "Booking Taken" : "Failed to send counter-offer",
                description: err.response?.data?.message || "Something went wrong.",
                variant: err.response?.status === 409 ? "default" : "destructive"
            });
            if (err.response?.status === 409 || err.response?.status === 401) {
                stopAlarmSound();
                sessionStorage.removeItem('activeRequest');
                onAction('taken');
            }
        } finally {
            setIsSubmittingCounter(false);
        }
    };

    const handleScheduleSubmit = async () => {
        if (!scheduleDate || !scheduleTime) {
            toast({ title: "Validation Error", description: "Date and Time are required.", variant: "destructive" });
            return;
        }

        setIsSubmittingSchedule(true);
        try {
            await API.patch(`/bookings/${request.bookingId}/propose-schedule`, {
                date: scheduleDate,
                time: scheduleTime,
                message: scheduleMessage
            });
            toast({ title: "Schedule Proposed", description: "Waiting for customer approval.", variant: "default" });

            stopAlarmSound();
            sessionStorage.removeItem('activeRequest');
            onAction('scheduled');
        } catch (err) {
            toast({ title: "Failed to propose schedule", description: err.response?.data?.message || err.message, variant: "destructive" });
        } finally {
            setIsSubmittingSchedule(false);
        }
    };

    const handleReject = (reason) => {
        const actualReason = typeof reason === 'string' ? reason : 'reject';
        if (socket && user) {
            socket.emit("reject_booking", {
                providerId: user._id,
                bookingId: request.bookingId,
                reason: actualReason
            });
        }
        stopAlarmSound();
        sessionStorage.removeItem('activeRequest');
        onAction();
    };



    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-xl p-4"
            >
                <motion.div
                    initial={{ scale: 0.9, y: 20 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.9, y: 20 }}
                    className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-card p-6 shadow-2xl scrollbar-hide dark:border-slate-700"
                >
                    <div className="absolute top-0 left-0 w-full h-1 bg-blue-500/20">
                        <motion.div
                            initial={{ width: "100%" }}
                            animate={{ width: "0%" }}
                            transition={{ duration: 120, ease: "linear" }}
                            className="h-full bg-blue-500"
                        />
                    </div>

                    <div className="flex flex-col items-center text-center space-y-4">
                        <div className="h-14 w-14 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center relative">
                            <motion.div
                                animate={{ scale: [1, 1.2, 1] }}
                                transition={{ repeat: Infinity, duration: 1 }}
                                className="absolute inset-0 bg-blue-500/20 rounded-full"
                            />
                            <Bell className="h-7 w-7 text-blue-600 animate-bounce" />
                        </div>

                        <div className="space-y-1">
                            <h2 className="text-2xl font-semibold tracking-tight">New Request!</h2>
                        </div>

                        {isScheduling ? (
                            <div className="w-full bg-muted/50 rounded-2xl p-5 space-y-4 text-left border border-border">
                                <h3 className="text-sm font-semibold text-foreground text-center">Propose New Time</h3>

                                <div className="space-y-2">
                                    <label className="text-[12.5px] text-muted-foreground">Date</label>
                                    <input
                                        type="date"
                                        value={scheduleDate}
                                        onChange={(e) => setScheduleDate(e.target.value)}
                                        className="w-full bg-background border border-border rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                                        min={new Date().toISOString().split('T')[0]}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[12.5px] text-muted-foreground">Time</label>
                                    <input
                                        type="time"
                                        value={scheduleTime}
                                        onChange={(e) => setScheduleTime(e.target.value)}
                                        className="w-full bg-background border border-border rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[12.5px] text-muted-foreground">Message for Customer</label>
                                    <textarea
                                        placeholder="e.g. Can we do it at this time? I'm currently busy."
                                        value={scheduleMessage}
                                        onChange={(e) => setScheduleMessage(e.target.value)}
                                        className="w-full bg-background border border-border rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none h-20"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3 pt-2">
                                    <button
                                        onClick={() => setIsScheduling(false)}
                                        className="h-12 rounded-xl border-2 border-border bg-background hover:bg-muted flex items-center justify-center transition-all font-semibold text-[11px] text-muted-foreground"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleScheduleSubmit}
                                        disabled={isSubmittingSchedule}
                                        className="h-12 rounded-xl bg-amber-500 text-white shadow-sm hover:scale-[1.02] active:scale-95 flex items-center justify-center transition-all font-semibold text-[11px] disabled:opacity-50"
                                    >
                                        {isSubmittingSchedule ? 'Sending...' : 'Send Proposal'}
                                    </button>
                                </div>
                            </div>
                        ) : isCountering ? (
                            <div className="w-full bg-muted/50 rounded-2xl p-5 space-y-4 text-left border border-border">
                                <h3 className="text-sm font-semibold text-foreground text-center">Propose Counter Offer</h3>

                                <div className="space-y-2">
                                    <label className="text-[12.5px] text-muted-foreground">Counter Amount (₹)</label>
                                    <input
                                        type="number"
                                        placeholder={`Between ₹${baseCustomerOffer + 1} and ₹${baseFixedPrice}`}
                                        value={counterAmount}
                                        onChange={(e) => setCounterAmount(e.target.value)}
                                        className="w-full bg-background border border-border rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-purple-500 outline-none"
                                    />
                                    <p className="text-[10.5px] text-muted-foreground">
                                        Must be greater than customer's offer (₹{baseCustomerOffer}) and less than or equal to fixed price (₹{baseFixedPrice}).
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 gap-3 pt-2">
                                    <button
                                        onClick={() => setIsCountering(false)}
                                        className="h-12 rounded-xl border-2 border-border bg-background hover:bg-muted flex items-center justify-center transition-all font-semibold text-[11px] text-muted-foreground"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleCounterSubmit}
                                        disabled={isSubmittingCounter}
                                        className="h-12 rounded-xl bg-purple-600 text-white shadow-sm hover:scale-[1.02] active:scale-95 flex items-center justify-center transition-all font-semibold text-[11px] disabled:opacity-50"
                                    >
                                        {isSubmittingCounter ? 'Sending...' : 'Send Counter'}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="w-full bg-muted/50 rounded-2xl p-5 space-y-4 text-left border border-border">
                                    <div className="flex items-start gap-3">
                                        <ShieldAlert className="h-5 w-5 text-blue-600 mt-1" />
                                        <div>
                                            <p className="text-[12.5px] text-muted-foreground">Service Requested</p>
                                            <p className="font-semibold text-lg text-foreground">{request.serviceName}</p>
                                        </div>
                                    </div>

                                    {requestWhen(request.bookingDate, request.bookingTime) && (
                                        <div className="flex items-start gap-3" data-request-when>
                                            <Clock className="h-5 w-5 text-blue-600 mt-1" />
                                            <div>
                                                <p className="text-[12.5px] text-muted-foreground">Date & time</p>
                                                <p className="font-semibold text-[16px] text-foreground">{requestWhen(request.bookingDate, request.bookingTime)}</p>
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-start gap-3">
                                        <MapPin className="h-5 w-5 text-blue-600 mt-1" />
                                        <div>
                                            <p className="text-[12.5px] text-muted-foreground flex items-center gap-2">
                                                Location
                                                <span className={`text-[10.5px] px-1.5 py-0.5 rounded-md font-bold ${request.serviceLocation === 'shop' ? 'bg-blue-100 text-blue-700' : 'bg-blue-100 text-blue-700'}`}>
                                                    {request.serviceLocation === 'shop' ? 'At Shop' : 'At Home'}
                                                </span>
                                            </p>
                                            <p className="font-bold text-sm text-foreground">{request.serviceLocation === 'shop' ? 'Customer will visit your shop' : request.address}</p>
                                        </div>
                                    </div>

                                    {/* Detailed Bill Breakdown */}
                                    <div className="border-t border-border pt-3 space-y-2">
                                        <p className="text-[12.5px] text-muted-foreground">Payment Details</p>
                                        
                                        <div className="space-y-1.5 text-[12.5px] text-muted-foreground">
                                            <div className="flex justify-between">
                                                <span>Base Price</span>
                                                <span className="text-foreground">{rupees(basePrice)}</span>
                                            </div>
                                            
                                            {travelChargeAmount > 0 && (
                                                <div className="flex justify-between text-slate-500">
                                                    <span>Travel Charge</span>
                                                    <span className="text-foreground">+ {rupees(travelChargeAmount)}</span>
                                                </div>
                                            )}
                                            
                                            {nightChargeAmount > 0 && (
                                                <div className="flex justify-between text-slate-500">
                                                    <span>Night Charge</span>
                                                    <span className="text-foreground">+ {rupees(nightChargeAmount)}</span>
                                                </div>
                                            )}
                                            
                                            {taxesAndFees > 0 && (
                                                <div className="flex justify-between text-slate-500">
                                                    <span>Taxes & Fee</span>
                                                    <span className="text-foreground">+ {rupees(taxesAndFees)}</span>
                                                </div>
                                            )}

                                            {totalDiscount > 0 && (
                                                <div className="flex justify-between text-blue-600 dark:text-blue-400">
                                                    <span>Offers & Discounts</span>
                                                    <span>- {rupees(totalDiscount)}</span>
                                                </div>
                                            )}
                                            
                                            <div className="flex justify-between items-center pt-2 border-t border-border text-sm font-semibold text-foreground">
                                                <span className="flex items-center gap-1.5">
                                                    Job total
                                                    {request.customerOffer ? (
                                                        <span className="text-[10.5px] text-blue-600 font-semibold bg-blue-100 dark:bg-blue-900/30 px-1.5 py-0.5 rounded-full">Proposed</span>
                                                    ) : totalDiscount > 0 ? (
                                                        <span className="text-[10.5px] text-emerald-700 font-semibold bg-emerald-100 dark:bg-emerald-900/30 px-1.5 py-0.5 rounded-full">Discounted</span>
                                                    ) : null}
                                                </span>
                                                <span data-job-value className="text-emerald-600 dark:text-emerald-400 text-base">{rupees(jobValue)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div data-job-payment className="pt-3 border-t border-border">
                                        {fromWallet > 0 || byRozSewa > 0 ? (
                                            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-500/10">
                                                <p className="flex items-center gap-1.5 text-[14px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                    <Check className="h-4 w-4 shrink-0" />
                                                    {left > 0 ? `${rupees(fromWallet + byRozSewa)} already paid` : 'Already paid in full'}
                                                </p>
                                                <p className="mt-1 text-[12.5px] leading-relaxed text-emerald-800 dark:text-emerald-200/90">
                                                    {fromWallet > 0 ? 'Paid from the customer\'s RozSewa wallet.' : 'Paid by RozSewa.'} It is added to your wallet, after commission, when the job is done.
                                                </p>
                                                {left > 0 && (
                                                    <p className="mt-2 text-[13px] font-semibold text-foreground">
                                                        {request.paymentMode === 'now' ? `Customer pays the other ${rupees(left)} online` : `Collect ${rupees(left)} after the job`}
                                                    </p>
                                                )}
                                            </div>
                                        ) : (
                                            <>
                                                <p className="text-[12.5px] text-muted-foreground">Payment Mode</p>
                                                <p className={`font-bold text-xs ${request.paymentMode === 'now' ? 'text-blue-600' : 'text-amber-600'}`}>
                                                    {request.paymentMode === 'now' ? 'Wait for Online Pay' : 'Pay After Job (COD)'}
                                                </p>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {request.bargainDiscount > 0 ? (
                                    <div data-request-actions className="sticky -bottom-6 -mb-6 flex w-full flex-col gap-2 bg-card pb-6 pt-3">
                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                onClick={handleReject}
                                                className="h-12 rounded-2xl border-2 border-rose-500/10 bg-background hover:bg-rose-50 flex items-center justify-center gap-1 transition-all font-semibold text-[11px] text-rose-600 group"
                                            >
                                                <X className="h-4 w-4" /> Reject
                                            </button>
                                            <button
                                                onClick={() => handleAccept('accept')}
                                                className="h-12 rounded-2xl bg-blue-600 text-white shadow-lg hover:bg-blue-700 hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-1 transition-all font-semibold text-[11px] group"
                                            >
                                                <Check className="h-4 w-4" /> Accept Offer
                                            </button>
                                        </div>
                                        <div className="flex flex-col gap-2 w-full">
                                            <button
                                                onClick={() => setIsCountering(true)}
                                                className="w-full h-12 rounded-2xl border-2 border-purple-500/20 bg-purple-50 hover:bg-purple-100 flex items-center justify-center transition-all font-semibold text-[11px] text-purple-700 group"
                                            >
                                                Counter Offer
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div data-request-actions className="sticky -bottom-6 -mb-6 grid w-full grid-cols-3 gap-2 bg-card pb-6 pt-3">
                                        <button
                                            onClick={handleReject}
                                            className="h-14 rounded-2xl border-2 border-border bg-background hover:bg-muted flex flex-col items-center justify-center gap-1 transition-all font-semibold text-[11px] text-muted-foreground group"
                                        >
                                            <X className="h-4 w-4 group-hover:scale-110 transition-transform" /> Reject
                                        </button>
                                        <button
                                            onClick={() => setIsScheduling(true)}
                                            className="h-14 rounded-2xl border-2 border-amber-200 bg-amber-50 hover:bg-amber-100 flex flex-col items-center justify-center gap-1 transition-all font-semibold text-[11px] text-amber-700 group"
                                        >
                                            <Clock className="h-4 w-4 group-hover:scale-110 transition-transform" /> Schedule
                                        </button>
                                        <button
                                            onClick={() => handleAccept()}
                                            className="h-14 rounded-2xl bg-blue-600 text-white shadow-sm hover:shadow-blue-500/40 hover:scale-[1.02] active:scale-95 flex flex-col items-center justify-center gap-1 transition-all font-semibold text-[11px] group"
                                        >
                                            <Check className="h-4 w-4 group-hover:scale-110 transition-transform" /> Accept
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
};

export default IncomingRequestModal;
