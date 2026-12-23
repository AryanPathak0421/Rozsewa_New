const PartnerProgram = require('../../models/PartnerProgram');

class FreeTrialStrategy {
    getMetadata() {
        return {
            id: "FREE_TRIAL",
            name: "Free Onboarding Benefits",
            description: "Quota of free trial jobs for new joining partners",
            enabled: true
        };
    }
    
    /**
     * Where a partner stands with free services, and why. Billing and every
     * screen that shows a number read this, so nobody is told a job is free
     * and then charged for it.
     *
     * Decided by the counts alone. trialCompletedAt is only a record: it was
     * also set too early (free leads under a larger quota) and stayed set when
     * a free service was given back, and either one cost the partner money.
     *
     * reason: 'active' | 'off' | 'category' | 'used'
     */
    static standing(rules, provider, category) {
        const base = rules ? (Number(rules.freeServiceCount) || 0) : 3;
        const extra = provider.freeTrial?.extraFreeServices || 0;
        const used = provider.freeTrial?.usedServices || 0;
        const total = base + extra;
        const at = (reason, left = 0) => ({ reason, base, extra, total, used, left });

        if (rules && (!rules.freeTrialEnabled || total <= 0)) return at('off');
        if (rules && rules.applyTo === 'selected' && category) {
            const id = String(category._id || category);
            if (!(rules.selectedCategories || []).some(c => String(c) === id)) return at('category');
        }
        return total > used ? at('active', total - used) : at('used');
    }

    /** The same, reading the admin's rules itself. */
    static async of(provider, category = provider.vendorType) {
        return FreeTrialStrategy.standing(await PartnerProgram.findOne(), provider, category);
    }

    async evaluate(bookingAmount, provider, category, session) {
        const rules = session ? await PartnerProgram.findOne().session(session) : await PartnerProgram.findOne();
        const { reason, base, extra, used, left } = FreeTrialStrategy.standing(rules, provider, category);

        if (reason === 'active') {
            return {
                rate: 0,
                source: 'FREE_TRIAL',
                ruleName: this.getMetadata().name,
                isFreeTrial: true,
                metadata: {
                    totalServices: base,
                    extraFreeServices: extra,
                    usedServices: used,
                    remainingServices: left
                }
            };
        }

        return null;
    }
}

module.exports = FreeTrialStrategy;
