import "dotenv/config"
import express, { Request, Response} from "express"
import cors from "cors"
import cookieParser from "cookie-parser";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(express.json())

const allowedOrigins: string[] = [
  'http://localhost:5173'
];

app.use(cors({
    origin: allowedOrigins,
    credentials: true
}));

app.use(cookieParser());

app.get('/', (req: Request, res: Response) => {
  res.json({ status: 'Employee Management API is running' });
});

app.listen(PORT, () => {
    console.log(`Server running on port: ${PORT}`)
});
