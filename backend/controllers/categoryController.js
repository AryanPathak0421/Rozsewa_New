const Category = require('../models/Category');
const { subcategoryLookup } = require('../utils/serviceSubcategories');

// @desc    Get all active categories
// @route   GET /api/categories
// @access  Public
const getPublicCategories = async (req, res) => {
    try {
        let categories = await Category.find({ isActive: true }).sort({ index: 1 });
        const { providerType } = req.query;
        if (providerType === 'sewak' || providerType === 'partner') {
            categories = categories.filter(c => !c.visibleTo || c.visibleTo === 'both' || c.visibleTo === providerType);
        }
        // Each service with its subcategory, so the lists can be grouped.
        const subcategoryOf = await subcategoryLookup(categories.map(c => c._id));
        res.json(categories.map(c => {
            const category = c.toJSON();
            return { ...category, services: (category.services || []).map(s => ({ ...s, subcategory: subcategoryOf(c._id, s) })) };
        }));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = { getPublicCategories };
