import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { createBooking as createBookingApi } from "../../services/apiBookings";

export function useCreateBooking() {
  const queryClient = useQueryClient();

  const { mutate: createBooking, isPending: isLoading } = useMutation({
    mutationFn: createBookingApi,
    onSuccess: () => {
      toast.success("Booking successfully created");
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (err) => {
      toast.error(err.message || "Failed to create booking");
    },
  });

  return { createBooking, isLoading };
}
