/** Customers, bookings and the board. Only this module writes the calendar of units. */
@ApplicationModule(allowedDependencies = {"shared", "accounts", "catalogue"})
package com.pegandhire.bookings;

import org.springframework.modulith.ApplicationModule;
