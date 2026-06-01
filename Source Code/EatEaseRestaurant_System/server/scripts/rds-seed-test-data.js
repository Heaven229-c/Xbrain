import { assertRdsEnv } from "../rds/sequelize.js";
import { rdsModels, sequelize } from "../rds/index.js";

const {
    Category,
    Product,
    ProductCategory,
    ProductSubCategory,
    RestaurantTable,
    SubCategory,
    SubCategoryCategory,
} = rdsModels;

const now = new Date();

const category = {
    id: "65f000000000000000000001",
    name: "W5 Demo Mains",
    description: "Demo category for Week 5 RDS verification",
    image: "https://placehold.co/600x400?text=EatEase+Mains",
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
};

const subCategory = {
    id: "65f000000000000000000002",
    name: "W5 Demo Bestseller",
    image: "https://placehold.co/600x400?text=EatEase+Bestseller",
    createdAt: now,
    updatedAt: now,
};

const products = [
    {
        id: "65f000000000000000000101",
        name: "W5 Demo Beef Pho",
        image: ["https://placehold.co/600x400?text=Beef+Pho"],
        price: 75000,
        discount: 0,
        description: "Demo menu item used to verify ECS, ALB, CloudFront, and RDS integration.",
        moreDetails: { spiceLevel: "mild", demo: true },
        publish: true,
        stock: 50,
        status: "available",
        preparationTime: 12,
        isFeatured: true,
        options: [],
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
    },
    {
        id: "65f000000000000000000102",
        name: "W5 Demo Spring Rolls",
        image: ["https://placehold.co/600x400?text=Spring+Rolls"],
        price: 45000,
        discount: 0,
        description: "Second demo item for product list and pagination checks.",
        moreDetails: { vegetarian: true, demo: true },
        publish: true,
        stock: 40,
        status: "available",
        preparationTime: 8,
        isFeatured: false,
        options: [],
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
    },
];

const tables = [
    {
        id: "65f000000000000000000201",
        tableNumber: "W5-01",
        capacity: 4,
        status: "available",
        location: "W5 demo area",
        description: "Demo table for Week 5 RDS verification",
        isActive: true,
        createdAt: now,
        updatedAt: now,
    },
];

try {
    assertRdsEnv();
    await sequelize.authenticate();

    await sequelize.transaction(async (transaction) => {
        await Category.upsert(category, { transaction });
        await SubCategory.upsert(subCategory, { transaction });

        await SubCategoryCategory.upsert({
            categoryId: category.id,
            subCategoryId: subCategory.id,
        }, { transaction });

        for (const product of products) {
            await Product.upsert(product, { transaction });
            await ProductCategory.upsert({
                productId: product.id,
                categoryId: category.id,
            }, { transaction });
            await ProductSubCategory.upsert({
                productId: product.id,
                subCategoryId: subCategory.id,
            }, { transaction });
        }

        for (const table of tables) {
            await RestaurantTable.upsert(table, { transaction });
        }
    });

    const [productCount, categoryCount, tableCount] = await Promise.all([
        Product.count(),
        Category.count(),
        RestaurantTable.count(),
    ]);

    console.log("RDS test data seeded without destructive changes");
    console.log(`products=${productCount}`);
    console.log(`categories=${categoryCount}`);
    console.log(`restaurant_tables=${tableCount}`);
} catch (error) {
    console.error("RDS test seed failed:", error);
    process.exitCode = 1;
} finally {
    await sequelize.close();
}
