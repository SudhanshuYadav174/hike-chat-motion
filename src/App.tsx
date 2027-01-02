import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { ChatLayout } from "./components/ChatLayout";

const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
});
export default function App() {
  return (
    <QueryClientProvider client={client}>
      <ChatLayout />
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
