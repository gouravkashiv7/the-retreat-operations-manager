import { useQuery } from "@tanstack/react-query";
import supabase from "../../services/supabase";

/**
 * Fetches external availability from a Supabase Edge Function
 * that already handles fetching and parsing iCal data for a specific accommodation.
 */
export function useExternalAvailability(id, url, enabled = false) {
  const {
    isLoading,
    isFetching,
    data: externalBookings,
    error,
    refetch,
  } = useQuery({
    queryKey: ["external-availability", id],
    queryFn: async () => {
      if (!id) return [];
      try {
        const type = id.split("-")[0]; // 'room' or 'cabin'
        const rawId = id.split("-")[1];
        const paramName = type === "room" ? "roomId" : "cabinId";

        const { data, error } = await supabase.functions.invoke(
          `get-live-availability?${paramName}=${rawId}`,
          { method: "GET" }, // The function reads url.searchParams
        );
        if (error) throw error;

        // Map the backend structure to the frontend structure
        // Backend returns: { blocked_dates: [{ startDate, endDate, source, ... }] }
        // We filter for external_ota events (internal ones are handled by useCalendarBookings)
        return (data.blocked_dates || [])
          .filter((b) => b.source === "external_ota")
          .map((booking) => ({
            startDate: booking.startDate,
            endDate: booking.endDate,
            summary: "External Booking",
            platform: "goibibo", // Hardcoding to goibibo for now as that's the primary use case, or we can make it dynamic if the backend provides it
            isExternal: true,
            status: "confirmed",
          }));
      } catch (err) {
        console.error("External Calendar could not be loaded:", err.message);
        throw err;
      }
    },
    enabled: enabled && !!id,
    staleTime: 5 * 60 * 1000, // 5 minutes
    retry: 2,
  });

  return { isLoading, isFetching, externalBookings, error, refetch };
}


