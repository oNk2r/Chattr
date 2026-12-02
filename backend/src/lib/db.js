import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

async function connectDB() {
    try {
        const mongoUri = process.env.MONGO_URL || process.env.MONGO_URI;

        if (!mongoUri) {
            throw new Error("MONGO_URL is not defined in environment variables");
        }

        await mongoose.connect(mongoUri);
        console.log("Connected to MongoDB: ", mongoose.connection.host);

    } catch (error) {
        console.error("Failed to connect to MongoDB", error);
        process.exit(1);
    }
}

export default connectDB;