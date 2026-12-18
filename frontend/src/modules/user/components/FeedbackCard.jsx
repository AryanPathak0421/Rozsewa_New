import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Star, Loader2, CheckCircle2, MessageSquareHeart } from "lucide-react";
import API from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/components/ui/use-toast";

const TOPICS = [
  { id: "app", label: "App" },
  { id: "service", label: "Service" },
  { id: "pricing", label: "Pricing" },
  { id: "suggestion", label: "Suggestion" },
  { id: "other", label: "Other" },
];
const RATING_WORDS = ["", "Very bad", "Bad", "Okay", "Good", "Excellent"];
const MAX = 1000;

/**
 * "Share your feedback" on the customer home. Goes to POST /app-feedback and
 * shows up for the admin under User Feedback.
 */
const FeedbackCard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [topic, setTopic] = useState("app");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const shown = hover || rating;
  const canSend = rating > 0 && message.trim().length >= 5 && !sending;

  const submit = async (e) => {
    e.preventDefault();
    if (!canSend) return;
    setSending(true);
    try {
      await API.post("/app-feedback", { rating, topic, message: message.trim() });
      setSent(true);
    } catch (err) {
      toast({
        title: "Could not send feedback",
        description: err.response?.data?.message || "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setRating(0);
    setTopic("app");
    setMessage("");
    setSent(false);
  };

  return (
    <section className="pt-2" aria-labelledby="feedback-title">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        {sent ? (
          <div className="flex flex-col items-center py-4 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-500/10">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            </div>
            <p className="mt-3 text-[16px] font-semibold text-slate-900 dark:text-white">Thank you!</p>
            <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">Your feedback helps us make RozSewa better.</p>
            <button type="button" onClick={reset} className="mt-4 text-[13px] font-semibold text-blue-600 dark:text-blue-400">
              Send another
            </button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                <MessageSquareHeart className="h-5 w-5" />
              </div>
              <div>
                <h2 id="feedback-title" className="text-[16px] font-semibold text-slate-900 dark:text-white">Share your feedback</h2>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">How was your experience with RozSewa?</p>
              </div>
            </div>

            {/* Stars */}
            <div className="mt-4 flex items-center gap-1.5" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  aria-pressed={rating === n}
                  onClick={() => setRating(n)}
                  onMouseEnter={() => setHover(n)}
                  className="p-0.5"
                >
                  <Star className={`h-8 w-8 transition-colors ${n <= shown ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-600"}`} />
                </button>
              ))}
              {shown > 0 && <span className="ml-2 text-[13px] font-medium text-slate-600 dark:text-slate-300">{RATING_WORDS[shown]}</span>}
            </div>

            {/* Topic */}
            <div className="mt-4 flex flex-wrap gap-2">
              {TOPICS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTopic(t.id)}
                  className={`rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors ${topic === t.id
                    ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Message */}
            <div className="mt-3">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value.slice(0, MAX))}
                rows={3}
                placeholder="Tell us what you liked or what we can improve…"
                aria-label="Your feedback"
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-[14px] text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <p className="mt-1 text-right text-[11px] text-slate-400">{message.length}/{MAX}</p>
            </div>

            {user ? (
              <button
                type="submit"
                disabled={!canSend}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {sending && <Loader2 className="h-4 w-4 animate-spin" />} Submit feedback
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="mt-1 w-full rounded-xl border border-slate-300 py-3 text-[14px] font-semibold text-slate-900 dark:border-slate-700 dark:text-white"
              >
                Log in to share feedback
              </button>
            )}
            {user && rating === 0 && <p className="mt-2 text-center text-[11.5px] text-slate-400">Tap a star to rate us</p>}
          </form>
        )}
      </div>
    </section>
  );
};

export default FeedbackCard;
