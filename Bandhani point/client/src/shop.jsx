import React, { createContext, useContext, useEffect, useState } from "react";
import api from "./client";

// Shared application state.
const StoreContext = createContext();

export function ShopProvider({ children }) {
  const [user, setUser] = useState(null);
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);
  const [address, setAddress] = useState(null); // user ka main (pehla) address

  // Cart aur wishlist ki ginti backend se laane wala function
  function refreshCounts() {
    if (!user) {
      setCartCount(0);
      setWishlistCount(0);
      return;
    }

    api
      .get("/cart")
      .then((res) => {
        let total = 0;
        res.data.items.forEach((item) => {
          total = total + item.quantity;
        });
        setCartCount(total);
      })
      .catch(() => {});

    api
      .get("/wishlist")
      .then((res) => {
        setWishlistCount(res.data.length);
      })
      .catch(() => {});
  }

  // User ka main address backend se laane wala function
  // Navbar ka "Deliver to" isi se bharta hai
  function refreshAddress() {
    api
      .get("/addresses")
      .then((res) => {
        if (res.data.length > 0) {
          setAddress(res.data[0]);
        } else {
          setAddress(null);
        }
      })
      .catch(() => {});
  }

  // Page khulte hi check karo ki user login hai ya nahi
  useEffect(() => {
    api
      .get("/auth/me")
      .then((res) => setUser(res.data))
      .catch(() => setUser(null));
  }, []);

  // Jab bhi user badle (login/logout), counts aur address update karo
  useEffect(() => {
    if (user) {
      refreshCounts();
      refreshAddress();
    } else {
      setCartCount(0);
      setWishlistCount(0);
      setAddress(null);
    }
  }, [user]);

  return (
    <StoreContext.Provider
      value={{
        user,
        setUser,
        cartCount,
        wishlistCount,
        refreshCounts,
        address,
        refreshAddress,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useShop() {
  return useContext(StoreContext);
}
