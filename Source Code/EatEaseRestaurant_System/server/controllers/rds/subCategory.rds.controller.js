import { rdsModels, sequelize } from "../../rds/index.js";
import { normalizeCategoryIds, toPlain, toPlainList } from "../../rds/serializers.js";

const { Category, SubCategory, SubCategoryCategory } = rdsModels;

function serializeSubCategory(record) {
    const item = toPlain(record);
    item.category = toPlainList(item.Categories || []);
    delete item.Categories;
    return item;
}

export const addSubCategoryController = async (req, res) => {
    try {
        const { name, image, category } = req.body;
        const categoryIds = normalizeCategoryIds(category);

        if (!name || !image || !categoryIds[0]) {
            return res.status(400).json({
                message: "Vui lÃ²ng Ä‘iá»n Ä‘áº§y Ä‘á»§ cÃ¡c trÆ°á»ng báº¯t buá»™c.",
                error: true,
                success: false,
            });
        }

        const subCategory = await sequelize.transaction(async (transaction) => {
            const created = await SubCategory.create({ name, image }, { transaction });
            await SubCategoryCategory.bulkCreate(
                categoryIds.map((categoryId) => ({ subCategoryId: created.id, categoryId })),
                { ignoreDuplicates: true, transaction },
            );
            return created;
        });

        const data = await SubCategory.findByPk(subCategory.id, { include: Category });

        return res.json({
            message: "ThÃªm loáº¡i sáº£n pháº©m thÃ nh cÃ´ng",
            data: serializeSubCategory(data),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const getSubCategoryController = async (req, res) => {
    try {
        const data = await SubCategory.findAll({
            include: Category,
            order: [["createdAt", "DESC"]],
        });

        return res.json({
            message: "Loáº¡i sáº£n pháº©m Data",
            data: data.map(serializeSubCategory),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const updateSubCategoryController = async (req, res) => {
    try {
        const { _id, name, image, category } = req.body;
        const categoryIds = normalizeCategoryIds(category);
        const subCategory = await SubCategory.findByPk(_id);

        if (!subCategory) {
            return res.status(400).json({ message: "KhÃ´ng tÃ¬m tháº¥y _id", error: true, success: false });
        }

        await sequelize.transaction(async (transaction) => {
            await subCategory.update({ name, image }, { transaction });
            await SubCategoryCategory.destroy({ where: { subCategoryId: _id }, transaction });
            await SubCategoryCategory.bulkCreate(
                categoryIds.map((categoryId) => ({ subCategoryId: _id, categoryId })),
                { ignoreDuplicates: true, transaction },
            );
        });

        const data = await SubCategory.findByPk(_id, { include: Category });

        return res.json({
            message: "Cáº­p nháº­t loáº¡i sáº£n pháº©m thÃ nh cÃ´ng",
            error: false,
            success: true,
            data: serializeSubCategory(data),
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};

export const deleteSubCategoryController = async (req, res) => {
    try {
        const { _id } = req.body;
        const subCategory = await SubCategory.findByPk(_id);
        if (!subCategory) {
            return res.json({
                message: "XÃ³a loáº¡i sáº£n pháº©m thÃ nh cÃ´ng",
                data: null,
                error: false,
                success: true,
            });
        }

        await sequelize.transaction(async (transaction) => {
            await SubCategoryCategory.destroy({ where: { subCategoryId: _id }, transaction });
            await subCategory.destroy({ transaction });
        });

        return res.json({
            message: "XÃ³a loáº¡i sáº£n pháº©m thÃ nh cÃ´ng",
            data: toPlain(subCategory),
            error: false,
            success: true,
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || error, error: true, success: false });
    }
};
