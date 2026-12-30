import { PAGE_SIZE } from "../utils/constants";
import { getToday, getTodayIST } from "../utils/helpers";
import supabase from "./supabase";
import { getAccommodationName } from "../utils/helpers";

export async function getBookings({ filter, sortBy, page }) {
  let query = supabase.from("bookings").select(
    `
            id,
            created_at,
            startDate,
            endDate,
            numNights,
            numGuests,
            totalPrice,
            status,
            guestId,
            guests:guestId  (
              fullName,
              email
            ),
            booking_cabins (
              cabins (
                name
              )
            ),
            booking_rooms (
              rooms (
                name
              )
            )
          `,
    { count: "exact" },
  );

  //Filter
  if (filter) query = query[filter.method || "eq"](filter.field, filter.value);
  // Always exclude admin blocks (guestId = 1) from the bookings list
  query = query.neq("guestId", 1);
  //Sort
  if (sortBy)
    query = query.order(sortBy.field, {
      ascending: sortBy.direction === "asc",
    });
  //Pagination
  if (page) {
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    query = query.range(from, to);
  }

  const { data, error, count } = await query;

  if (error) {
    console.error(error);
    throw new Error("Bookings could not be loaded.");
  }
  // Transform the data
  const transformedData = data.map((booking) => ({
    id: booking.id,
    created_at: booking.created_at,
    startDate: booking.startDate,
    endDate: booking.endDate,
    numNights: booking.numNights,
    numGuests: booking.numGuests,
    totalPrice: booking.totalPrice,
    status: booking.status,
    guestId: booking.guestId,
    guests: {
      fullName: booking.guests?.fullName || "",
      email: booking.guests?.email || "",
    },
    accommodation: {
      name: getAccommodationName(booking),
    },
  }));

  return { transformedData, count };
}

export async function getBooking(id) {
  const { data, error } = await supabase
    .from("bookings")
    .select(
      `
        id,
        created_at,
        startDate,
        endDate,
        numNights,
        numGuests,
        totalPrice,
        status,
        hasBreakfast,
        isPaid,
        observations,
        extrasPrice,
        accommodationPrice,
        paymenttype,
        amountpaid,
        guests:guestId (
          fullName,
          email,
          country,
          countryFlag,
          nationalId
        ),
        booking_cabins (
          cabins (
            name,
            regularPrice
          )
        ),
        booking_rooms (
          rooms (
            name,
            regularPrice
          )
        )
      `,
    )
    .eq("id", id);

  if (error || !data.length) {
    console.error(error);
    throw new Error("Booking not found");
  }

  const booking = data[0];

  const transformedBooking = {
    id: booking.id,
    created_at: booking.created_at,
    startDate: booking.startDate,
    endDate: booking.endDate,
    numNights: booking.numNights,
    numGuests: booking.numGuests,
    totalPrice: booking.totalPrice,
    status: booking.status,
    hasBreakfast: booking.hasBreakfast || false,
    isPaid: booking.isPaid || false,
    observations: booking.observations || "",
    extrasPrice: booking.extrasPrice || 0,
    accommodationPrice: booking.accommodationPrice || 0,
    paymentType: booking.paymenttype,
    amountPaid: booking.amountpaid,
    guests: {
      fullName: booking.guests?.fullName || "",
      email: booking.guests?.email || "",
      country: booking.guests?.country || "",
      countryFlag: booking.guests?.countryFlag || "",
      nationalId: booking.guests?.nationalId || "",
    },
    accommodation: {
      name: getAccommodationName(booking),
    },
    booking_cabins: booking.booking_cabins || [],
    booking_rooms: booking.booking_rooms || [],
  };

  return transformedBooking;
}

// Returns all BOOKINGS that are were created after the given date. Useful to get bookings created in the last 30 days, for example.
export async function getBookingsAfterDate(date) {
  const { data, error } = await supabase
    .from("bookings")
    .select("created_at, totalPrice, extrasPrice, status, observations")
    .gte("created_at", date)
    .lte("created_at", getToday({ end: true }));

  if (error) {
    console.error(error);
    throw new Error("Bookings could not get loaded");
  }

  return data;
}

// Returns all STAYS that are were created after the given date
export async function getStaysAfterDate(date) {
  const { data, error } = await supabase
    .from("bookings")
    // .select('*')
    .select("*, guests(fullName)")
    .gte("startDate", date)
    .lte("startDate", getToday());

  if (error) {
    console.error(error);
    throw new Error("Bookings could not get loaded");
  }

  return data;
}

export async function getStaysTodayActivity() {
  // First get all relevant bookings
  const { data, error } = await supabase
    .from("bookings")
    .select("*, guests(fullName, country, countryFlag)")
    .in("status", ["unconfirmed", "confirmed", "checked-in"])
    .neq("guestId", 1) // Exclude blocks and syncs
    .order("created_at");


  if (error) {
    console.error(error);
    throw new Error("Bookings could not get loaded");
  }

  // Then filter manually for today — use IST date to avoid midnight boundary issues
  const today = getTodayIST(); // e.g. "2026-02-23" in IST
  const todayActivity = (data || []).filter((booking) => {
    // booking.startDate and endDate are stored as date strings ("YYYY-MM-DD")
    // Direct string comparison is correct here since they have no time component
    const startDate = booking.startDate?.split("T")[0];
    const endDate = booking.endDate?.split("T")[0];

    return (
      ((booking.status === "unconfirmed" || booking.status === "confirmed") &&
        startDate === today) ||
      (booking.status === "checked-in" && endDate === today)
    );
  });

  return todayActivity;
}

export async function updateBooking(id, obj) {
  const { data, error } = await supabase
    .from("bookings")
    .update(obj)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    console.error(error);
    throw new Error("Booking could not be updated");
  }
  return data;
}

export async function deleteBooking(id) {
  // First, delete all related records from booking_cabins and booking_rooms
  const { error: cabinsError } = await supabase
    .from("booking_cabins")
    .delete()
    .eq("bookingId", id);

  if (cabinsError) {
    console.error("Error deleting booking cabins:", cabinsError);
    throw new Error("Booking cabins could not be deleted");
  }

  const { error: roomsError } = await supabase
    .from("booking_rooms")
    .delete()
    .eq("bookingId", id);

  if (roomsError) {
    console.error("Error deleting booking rooms:", roomsError);
    throw new Error("Booking rooms could not be deleted");
  }

  // Now delete the main booking record
  const { data, error } = await supabase.from("bookings").delete().eq("id", id);

  if (error) {
    console.error("Error deleting booking:", error);
    throw new Error("Booking could not be deleted");
  }

  return data;
}

export async function createBooking(newBookingData) {
  const { 
    selectedAccommodations, 
    guestCounts, 
    customPrices,
    totalPrice, 
    accommodationPrice,
    extrasPrice,
    guestId,
    startDate,
    endDate,
    numNights,
    numGuests,
    hasBreakfast,
    isPaid,
    paymentType,
    amountPaid,
    observations,
    status,
    guestEmail, // Added to pass to email function
    guestName   // Added to pass to email function
  } = newBookingData;

  // 1. Create the main booking
  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .insert([
      {
        guestId,
        startDate,
        endDate,
        numNights,
        numGuests,
        totalPrice,
        accommodationPrice,
        extrasPrice,
        hasBreakfast,
        isPaid,
        paymenttype: paymentType,
        amountpaid: amountPaid,
        observations,
        status: status || "unconfirmed",
      },
    ])
    .select()
    .single();

  if (bookingError) {
    throw new Error("Booking could not be created");
  }

  // 2. Link accommodations
  const accommodationPromises = selectedAccommodations.map(async (acc) => {
    const junctionTable = acc.type === "room" ? "booking_rooms" : "booking_cabins";
    const foreignKey = acc.type === "room" ? "roomId" : "cabinId";

    const { error: junctionError } = await supabase
      .from(junctionTable)
      .insert([{ 
        bookingId: booking.id, 
        [foreignKey]: acc.id,
        // We might want to store guestCount per room if schema allows, 
        // but current schema seems to just be a link
      }]);

    if (junctionError) {
      console.error(`Error linking ${acc.type} ${acc.id}:`, junctionError);
      throw new Error(`Failed to link ${acc.name}`);
    }
  });

  await Promise.all(accommodationPromises);

  // 3. Trigger Email Confirmation (Background)
  // We don't await this to keep the UI responsive, or we can await it if we want to confirm success
  if (guestEmail) {
    const accommodationDetails = selectedAccommodations.map((acc) => {
      const appliedPrice = customPrices?.[`${acc.type}-${acc.id}`] ?? acc.price ?? 0;
      return {
        label: acc.type === "cabin" ? "Cabin" : "Room",
        number: acc.name,
        description: acc.description || "",
        price: appliedPrice
      };
    });

    supabase.functions.invoke("send-booking-confirmation", {
      body: {
        bookingId: booking.id,
        guestEmail,
        guestName,
        startDate,
        endDate,
        numNights,
        numGuests,
        accommodations: accommodationDetails,
        totalPrice,
        status: status || "unconfirmed",
        paymentType,
        amountPaid,
        isPaid
      }
    }).then(({ error }) => {
      if (error) console.error("Error triggering booking confirmation email:", error);
      else console.log("Booking confirmation email triggered successfully");
    });
  }

  return booking;
}


export async function createBlock({
  startDate,
  endDate,
  accommodationId,
  type,
}) {
  // 1. Create the booking with status 'unconfirmed' to bypass DB constraint
  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .insert([
      {
        startDate: startDate,
        endDate: endDate,
        status: "confirmed", // changed to 'confirmed' per user request, bypassing valid_status check
        guestId: 1, // Using the dedicated admin block guest record
        numNights: 1,
        numGuests: 1,
        totalPrice: 0,
        extrasPrice: 0,
        accommodationPrice: 0,
        hasBreakfast: false,
        isPaid: false,
        observations: "ADMIN_BLOCK", // We use this flag to identify blocks in UI
      },
    ])
    .select()
    .single();

  if (bookingError) {
    console.error(bookingError);
    throw new Error("Block could not be created");
  }

  // 2. Link to room or cabin
  const junctionTable = type === "room" ? "booking_rooms" : "booking_cabins";
  const foreignKey = type === "room" ? "roomId" : "cabinId";

  const { error: junctionError } = await supabase
    .from(junctionTable)
    .insert([{ bookingId: booking.id, [foreignKey]: accommodationId }]);

  if (junctionError) {
    console.error(junctionError);
    // Cleanup if junction fails
    await supabase.from("bookings").delete().eq("id", booking.id);
    throw new Error("Block linkage could not be created");
  }

  return booking;
}

export async function getBookingsInDateRange(startDate, endDate) {
  const { data, error } = await supabase
    .from("bookings")
    .select(
      `
      id,
      startDate,
      endDate,
      status,
      observations,
      guests (fullName),
      booking_cabins (cabinId),
      booking_rooms (roomId)
    `,
    )
    .lte("startDate", endDate)
    .gte("endDate", startDate);

  if (error) {
    console.error(error);
    throw new Error("Bookings could not be loaded");
  }

  return data;
}
