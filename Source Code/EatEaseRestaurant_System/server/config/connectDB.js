import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

async function connectDB() {
    if (!process.env.MONGODB_URL) {
        throw new Error("Please provide MONGODB_URL in the .env file");
    }

    try {
        await mongoose.connect(process.env.MONGODB_URL);
    } catch (error) {
        console.log("MongoDB connect error", error);
        process.exit(1);
    }
}

export default connectDB;
