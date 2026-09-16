import { useState } from "react";
import { useAdminListQuotes } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";

export default function AdminQuotes() {
  const [search, setSearch] = useState("");
  const { data: quotes, isLoading } = useAdminListQuotes();

  const filteredQuotes = quotes?.filter(q => 
    q.name.toLowerCase().includes(search.toLowerCase()) || 
    (q.company && q.company.toLowerCase().includes(search.toLowerCase())) ||
    q.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Quote Requests</h1>
      </div>

      <div className="flex items-center gap-2 max-w-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search quotes..." 
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="border rounded-md bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Message</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8">Loading quotes...</TableCell>
              </TableRow>
            ) : filteredQuotes?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">No quote requests found.</TableCell>
              </TableRow>
            ) : (
              filteredQuotes?.map((quote) => (
                <TableRow key={quote.id}>
                  <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                    {new Date(quote.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{quote.name}</div>
                    <div className="text-xs text-muted-foreground">{quote.email}</div>
                    <div className="text-xs text-muted-foreground">{quote.phone}</div>
                  </TableCell>
                  <TableCell>{quote.company || "-"}</TableCell>
                  <TableCell className="max-w-md">
                    <div className="text-sm line-clamp-2" title={quote.message}>{quote.message}</div>
                    {quote.productIds && (
                      <div className="text-xs text-primary mt-1 font-medium">Ref: {quote.productIds}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="capitalize">{quote.status}</Badge>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}