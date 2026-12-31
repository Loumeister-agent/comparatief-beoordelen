import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

const NotFound = () => (
  <div className="flex min-h-screen items-center justify-center p-4 text-center">
    <div className="space-y-4">
      <h1 className="text-4xl font-extrabold leading-none tracking-tight">Deze pagina bestaat niet</h1>
      <Button asChild>
        <Link to="/">Terug naar overzicht</Link>
      </Button>
    </div>
  </div>
);

export default NotFound;
