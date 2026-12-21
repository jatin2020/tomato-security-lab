from datetime import datetime, timedelta, timezone
import hashlib
from pathlib import Path
import re

import openpyxl
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import MenuItem, Notification, Order, OrderItem, Restaurant, User

EXCEL_BRAND_METADATA = {
    "Homely": {
        "slug": "homely",
        "tagline": "Warm home-style Indian meals, dals, sabzis & comfort thalis",
        "cuisine_tags": ["North Indian", "Home Food", "Thalis", "Khichdi"],
        "logo_url": "/logos/homely.jpg",
        "accent_color": "#7C2D12",
        "rating": 4.4,
        "review_count": 4820,
        "delivery_time_mins": 26,
        "cost_for_two": 350,
        "locality": "Indiranagar",
        "city": "Bengaluru",
        "offer_text": "50% OFF up to ₹100",
        "is_pure_veg": False,
        "is_featured": True,
    },
    "Istah": {
        "slug": "istah",
        "tagline": "The Mediterranean Way — charcoal shawarmas, pita pockets & mezze",
        "cuisine_tags": ["Mediterranean", "Lebanese", "Shawarma", "Wraps"],
        "logo_url": "/logos/istah.jpg",
        "accent_color": "#0F4C81",
        "rating": 4.5,
        "review_count": 3190,
        "delivery_time_mins": 28,
        "cost_for_two": 420,
        "locality": "Koramangala",
        "city": "Bengaluru",
        "offer_text": "₹75 OFF above ₹299",
        "is_pure_veg": False,
        "is_featured": True,
    },
    "Khichdi In A Bowl": {
        "slug": "khichdi-in-a-bowl",
        "tagline": "Wholesome desi-ghee khichdi bowls & soul-soothing rice meals",
        "cuisine_tags": ["Khichdi", "Healthy", "North Indian", "Comfort Food"],
        "logo_url": "/logos/khichdi.jpg",
        "accent_color": "#3F6212",
        "rating": 4.3,
        "review_count": 2140,
        "delivery_time_mins": 22,
        "cost_for_two": 320,
        "locality": "HSR Layout",
        "city": "Bengaluru",
        "offer_text": "40% OFF up to ₹80",
        "is_pure_veg": True,
        "is_featured": True,
    },
    "Mealy": {
        "slug": "mealy",
        "tagline": "Your everyday meal — breakfast, award-winning thalis & bowls",
        "cuisine_tags": ["Indian", "Thalis", "Chinese", "Biryani"],
        "logo_url": "/logos/mealy.jpg",
        "accent_color": "#65A30D",
        "rating": 4.2,
        "review_count": 5310,
        "delivery_time_mins": 25,
        "cost_for_two": 360,
        "locality": "BTM Layout",
        "city": "Bengaluru",
        "offer_text": "Flat ₹100 OFF above ₹349",
        "is_pure_veg": False,
        "is_featured": True,
    },
    "Sassy Indian": {
        "slug": "sassy-indian",
        "tagline": "Bold curries, smoky kebabs & modern Indian feasts",
        "cuisine_tags": ["North Indian", "Kebabs", "Curries", "Biryani"],
        "logo_url": "/logos/sassy-indian.jpg",
        "accent_color": "#0F766E",
        "rating": 4.4,
        "review_count": 1950,
        "delivery_time_mins": 32,
        "cost_for_two": 480,
        "locality": "Jayanagar",
        "city": "Bengaluru",
        "offer_text": "20% OFF up to ₹120",
        "is_pure_veg": False,
        "is_featured": True,
    },
    "The Bowl Company": {
        "slug": "the-bowl-company",
        "tagline": "Chef-crafted continental, oriental & Indian meal bowls",
        "cuisine_tags": ["Bowls", "Continental", "Asian", "Healthy"],
        "logo_url": "/logos/the-bowl.jpg",
        "accent_color": "#18181B",
        "rating": 4.6,
        "review_count": 6420,
        "delivery_time_mins": 24,
        "cost_for_two": 450,
        "locality": "MG Road",
        "city": "Bengaluru",
        "offer_text": "Free Delivery on orders ₹199+",
        "is_pure_veg": False,
        "is_featured": True,
    },
    "Yum Biryani Bowls": {
        "slug": "yum-biryani-bowls",
        "tagline": "Slow-cooked Hyderabadi dum biryani bowls & royal kebabs",
        "cuisine_tags": ["Biryani", "Hyderabadi", "Kebabs", "Mughlai"],
        "logo_url": "/logos/yum-biryani.jpg",
        "accent_color": "#D97706",
        "rating": 4.3,
        "review_count": 2870,
        "delivery_time_mins": 29,
        "cost_for_two": 440,
        "locality": "Whitefield",
        "city": "Bengaluru",
        "offer_text": "50% OFF up to ₹125",
        "is_pure_veg": False,
        "is_featured": True,
    },
}

CURATED_RESTAURANTS = [
    {
        "slug": "mopp-parathas-pakodas",
        "name": "MOPP - Mad Over Parathas & Pakodas",
        "tagline": "Flaky stuffed parathas, crispy monsoon pakodas & kulhad chai",
        "cuisine_tags": ["Parathas", "Street Food", "North Indian", "Snacks"],
        "logo_url": "/logos/mopp.jpg",
        "accent_color": "#166534",
        "rating": 4.4,
        "review_count": 2340,
        "delivery_time_mins": 24,
        "cost_for_two": 300,
        "locality": "Indiranagar",
        "city": "Bengaluru",
        "offer_text": "₹60 OFF above ₹249",
        "is_pure_veg": True,
        "is_featured": True,
        "items": [
            ("Aloo Pyaz Tandoori Paratha (2 Pcs)", "Stuffed Parathas", "Served hot with white makkhan, curd and tangy mango pickle.", 169, True, True),
            ("Paneer Tikka Stuffed Paratha", "Stuffed Parathas", "Char-grilled spiced paneer folded inside crisp whole-wheat paratha.", 219, True, True),
            ("Gobi Adrak Paratha Meal", "Stuffed Parathas", "2 stuffed cauliflower parathas paired with raita and Punjabi chole.", 249, True, False),
            ("Cheese Chilli Garlic Paratha", "Stuffed Parathas", "Melted mozzarella, green chillies and roasted garlic stuffing.", 229, True, False),
            ("Crispy Onion & Palak Pakoda Platter", "Crispy Pakodas", "Golden gram-flour fritters dusted with chaat masala and mint chutney.", 149, True, True),
            ("Stuffed Paneer Bread Pakoda (2 Pcs)", "Crispy Pakodas", "Crisp bread pockets filled with spiced paneer & green chutney.", 139, True, False),
            ("Mirchi Vada & Aloo Bhajji Basket", "Crispy Pakodas", "Jodhpuri style crispy bhajjis with tamarind date dip.", 159, True, False),
            ("Kurkure Gobhi & Mix Veg Pakoda", "Crispy Pakodas", "Crunchy cauliflower and potato fritters for evening cravings.", 169, True, False),
            ("Adrak Elaichi Kulhad Chai (250 ml)", "Chai & Lassi", "Slow-brewed Assam tea infused with crushed ginger and cardamom.", 99, True, True),
            ("Patiala Mango Lassi", "Chai & Lassi", "Thick churned curd blended with Alphonso mango pulp.", 129, True, False),
            ("Paratha + Pakoda + Chai Family Box", "Combos", "4 assorted parathas, pakoda platter, curd, pickle and 2 chais.", 499, True, True),
        ],
    },
    {
        "slug": "navaras-foods",
        "name": "Navaras Foods",
        "tagline": "Nine flavors of India — royal handi biryanis, kebabs & mithai",
        "cuisine_tags": ["Biryani", "North Indian", "Kebabs", "Desserts"],
        "logo_url": "/logos/navaras.png",
        "accent_color": "#9A3412",
        "rating": 4.5,
        "review_count": 1760,
        "delivery_time_mins": 31,
        "cost_for_two": 520,
        "locality": "Koramangala",
        "city": "Bengaluru",
        "offer_text": "30% OFF up to ₹150",
        "is_pure_veg": False,
        "is_featured": True,
        "items": [
            ("Navaras Shahi Chicken Handi Biryani", "Handi Biryanis", "Clay-pot sealed basmati rice layered with saffron chicken and fried onions.", 349, False, True),
            ("Awadhi Mutton Dum Handi Biryani", "Handi Biryanis", "Tender slow-braised mutton cooked with aromatic rose water & spices.", 449, False, True),
            ("Subz Zafrani Handi Biryani", "Handi Biryanis", "Seasonal vegetables, paneer and long-grain basmati slow-cooked on dum.", 279, True, False),
            ("Murgh Malai Seekh Kebab (6 Pcs)", "Tandoor Kebabs", "Melt-in-mouth minced chicken skewers glazed with cream and cheese.", 299, False, True),
            ("Paneer Tikka Angara", "Tandoor Kebabs", "Smoky tandoori cottage cheese cubes marinated in hung curd & spices.", 269, True, False),
            ("Kathi Chicken Tikka Roll", "Street Rolls", "Flaky lachha paratha wrapped around charred chicken tikka & mint mayo.", 219, False, False),
            ("Old Delhi Butter Chicken", "Royal Curries", "Charcoal chicken simmered in velvety tomato-fenugreek makhani gravy.", 369, False, True),
            ("Dal Navaras Tadka", "Royal Curries", "24-hour simmered black lentils finished with cream and desi ghee.", 259, True, False),
            ("Kesar Pistachio Matka Kulfi", "Traditional Desserts", "Creamy saffron kulfi topped with roasted pistachios in clay pot.", 129, True, False),
            ("Navaras Royal Dawat Combo (Serves 2)", "Feast Combos", "Choice of biryani, 4 kebabs, raita and 2 gulab jamuns.", 649, False, True),
        ],
    },
    {
        "slug": "dominos-pizza",
        "name": "Domino's Pizza",
        "tagline": "Hot, cheesy hand-tossed pizzas, garlic breadsticks & choco lava",
        "cuisine_tags": ["Pizza", "Italian", "Fast Food", "Desserts"],
        "logo_url": "/logos/dominos.svg",
        "accent_color": "#006491",
        "rating": 4.3,
        "review_count": 14250,
        "delivery_time_mins": 25,
        "cost_for_two": 500,
        "locality": "Indiranagar",
        "city": "Bengaluru",
        "offer_text": "Flat ₹120 OFF above ₹399",
        "is_pure_veg": False,
        "is_featured": True,
        "items": [
            ("Margherita Cheese Burst (Medium)", "Classic Pizzas", "100% real mozzarella loaded with liquid cheese burst crust.", 349, True, True),
            ("Peppy Paneer Pizza (Medium)", "Classic Pizzas", "Flavorful trio of juicy paneer, crisp capsicum and spicy red paprika.", 459, True, True),
            ("Farmhouse Fresh Veggie Pizza", "Classic Pizzas", "Delightful combination of onion, capsicum, tomato and grilled mushroom.", 429, True, False),
            ("Chicken Dominator Pizza (Medium)", "Non-Veg Pizzas", "Loaded with double pepper barbecue chicken, peri-peri chicken & rashers.", 549, False, True),
            ("Pepper Barbecue & Onion Pizza", "Non-Veg Pizzas", "Zesty pepper barbecue chicken with crunchy caramelized onions.", 449, False, False),
            ("Indi Tandoori Paneer Pizza", "Gourmet Pizzas", "Tandoori paneer, red paprika and smoky mint mayo drizzle.", 489, True, False),
            ("Garlic Breadsticks + Cheesy Dip", "Sides & Breads", "Freshly baked herb-buttered breadsticks served with warm cheese dip.", 149, True, True),
            ("Stuffed Paneer & Corn Garlic Bread", "Sides & Breads", "Soft baked pocket stuffed with sweet corn, jalapenos & paneer.", 179, True, False),
            ("Taco Mexicana Veg (2 Pcs)", "Sides & Breads", "Crispy baked taco shells filled with kidney beans and spicy sauce.", 159, True, False),
            ("Choco Lava Cake", "Desserts & Drinks", "Warm chocolate cake with a molten dark fudge center.", 109, True, True),
            ("Pepsi 475ml", "Desserts & Drinks", "Chilled fizzy cola bottle.", 99, True, False),
            ("Party Combo for 2 (2 Med Pizzas + Garlic Bread + Pepsi)", "Value Combos", "Shareable combo with two medium pizzas, breadsticks and Pepsi.", 699, True, True),
        ],
    },
    {
        "slug": "kfc",
        "name": "KFC",
        "tagline": "World-famous crispy Hot & Crispy chicken, Zingers & buckets",
        "cuisine_tags": ["Fried Chicken", "Burgers", "Fast Food", "American"],
        "logo_url": "/logos/kfc.svg",
        "accent_color": "#E4002B",
        "rating": 4.2,
        "review_count": 11840,
        "delivery_time_mins": 26,
        "cost_for_two": 450,
        "locality": "Brigade Road",
        "city": "Bengaluru",
        "offer_text": "Free Zinger on ₹499+",
        "is_pure_veg": False,
        "is_featured": True,
        "items": [
            ("Classic Chicken Zinger Burger", "Burgers & Rolls", "Signature crunchy chicken fillet with lettuce and creamy mayo.", 209, False, True),
            ("Tandoori Zinger Burger", "Burgers & Rolls", "Crispy chicken fillet tossed in smoky tandoori sauce.", 229, False, True),
            ("Veg Zinger Burger", "Burgers & Rolls", "Golden veg patty layered with cheese slice and spicy mayo.", 189, True, False),
            ("Chicken Longer Roll (2 Pcs)", "Burgers & Rolls", "Tortilla wrap stuffed with crispy chicken strips and tangy salsa.", 239, False, False),
            ("Hot & Crispy Chicken (4 Pcs)", "Signature Chicken", "Signature 11-herb crunchy fried chicken pieces.", 419, False, True),
            ("Peri Peri Chicken Strips (6 Pcs)", "Signature Chicken", "Tender boneless chicken strips dusted with fiery peri peri spice.", 299, False, False),
            ("Smoky Red Grilled Chicken (5 Pcs)", "Signature Chicken", "Juicy flame-grilled chicken marinated in signature red spices.", 469, False, False),
            ("Chicken Popcorn (Large)", "Snacks & Sides", "Bite-sized crispy chicken nuggets served with tomato & chilli dips.", 229, False, True),
            ("Popcorn Chicken Rice Bowl", "Rice Bowlz", "Herbed rice topped with crispy popcorn chicken & savory gravy.", 219, False, False),
            ("Mint Mojito Crusher", "Beverages", "Refreshing chilled mint-lime beverage.", 119, True, False),
            ("6 Pc Hot & Crispy Bucket + Fries + Pepsi", "Buckets & Combos", "6 pieces Hot & Crispy chicken with medium fries and 2 drinks.", 679, False, True),
        ],
    },
    {
        "slug": "burger-king",
        "name": "Burger King",
        "tagline": "Flame-grilled Whoppers, crispy burgers, fries & thick shakes",
        "cuisine_tags": ["Burgers", "Fast Food", "American", "Beverages"],
        "logo_url": "/logos/burger-king.svg",
        "accent_color": "#D62300",
        "rating": 4.3,
        "review_count": 9650,
        "delivery_time_mins": 23,
        "cost_for_two": 380,
        "locality": "Koramangala",
        "city": "Bengaluru",
        "offer_text": "2 Crispy Veg Burgers @ ₹159",
        "is_pure_veg": False,
        "is_featured": True,
        "items": [
            ("Veg Whopper", "Whoppers", "Signature flame-grilled veg patty with juicy tomatoes, pickles & mayo.", 189, True, True),
            ("Chicken Whopper", "Whoppers", "Iconic flame-grilled chicken patty topped with smoky sauces & veggies.", 219, False, True),
            ("Mutton Whopper", "Whoppers", "Rich flame-grilled mutton patty inside a soft sesame bun.", 319, False, False),
            ("Crispy Veg Burger", "Value Burgers", "Crunchy herb-spiced veg patty with lettuce and creamy sauce.", 99, True, True),
            ("Crispy Chicken Burger", "Value Burgers", "Crispy golden chicken patty with tangy sauces.", 119, False, False),
            ("Paneer Royale Burger", "Gourmet Burgers", "Thick crisp paneer patty glazed with makhani & tandoori dressing.", 219, True, False),
            ("Peri Peri Fries (King)", "Fries & Sides", "Crispy salted fries tossed with spicy peri peri seasoning.", 139, True, True),
            ("Cheesy Fries", "Fries & Sides", "Golden fries drizzled generously with warm melted cheddar sauce.", 149, True, False),
            ("Crunchy Chicken Nuggets (8 Pcs)", "Fries & Sides", "Tender golden-fried chicken nuggets with smoky BBQ dip.", 199, False, False),
            ("Belgian Chocolate Thick Shake", "Shakes & Desserts", "Rich creamy Belgian chocolate shake.", 169, True, False),
            ("Double Whopper Feast Combo", "King Combos", "Chicken Whopper + Veg Whopper + 2 Medium Fries + 2 Colas.", 599, False, True),
        ],
    },
    {
        "slug": "taco-bell",
        "name": "Taco Bell",
        "tagline": "Crunchy Mexican tacos, cheesy quesadillas, burritos & nachos",
        "cuisine_tags": ["Mexican", "Tacos", "Burritos", "Fast Food"],
        "logo_url": "/logos/taco-bell.svg",
        "accent_color": "#702082",
        "rating": 4.2,
        "review_count": 4120,
        "delivery_time_mins": 27,
        "cost_for_two": 440,
        "locality": "Indiranagar",
        "city": "Bengaluru",
        "offer_text": "Flat 25% OFF on Cravings Box",
        "is_pure_veg": False,
        "is_featured": True,
        "items": [
            ("Naked Chicken Taco", "Tacos", "Crispy spiced chicken shell filled with lettuce, cheddar & creamy ranch.", 249, False, True),
            ("Crunchy Pinto Bean Taco (2 Pcs)", "Tacos", "Crisp corn shells packed with seasoned pinto beans, salsa & cheese.", 199, True, True),
            ("Soft Fajita Veg Taco (2 Pcs)", "Tacos", "Warm flour tortillas loaded with grilled peppers, beans and sour cream.", 219, True, False),
            ("7 Layer Burrito Veg", "Burritos & Bowls", "Warm tortilla stuffed with Mexican rice, beans, guacamole & nacho cheese.", 269, True, True),
            ("Grilled Chicken Chipotle Burrito", "Burritos & Bowls", "Smoky chipotle chicken rolled with rice, pico de gallo and cheese.", 299, False, False),
            ("Loaded Fajita Rice Bowl", "Burritos & Bowls", "Cilantro-lime rice topped with black beans, corn salsa & sour cream.", 279, True, False),
            ("Cheesy Chicken Quesadilla", "Quesadillas", "Grilled tortilla folded with molten three-cheese blend & spiced chicken.", 259, False, True),
            ("Loaded Nachos Grande", "Nachos & Sides", "Tortilla chips topped with warm nacho cheese, jalapenos & salsa.", 199, True, False),
            ("Cinnamon Twists", "Desserts", "Crisp puffed twists dusted with sweet cinnamon sugar.", 99, True, False),
            ("Big Bell Cravings Box", "Cravings Boxes", "Crunchy Taco + Burrito + Cinnamon Twists + Nachos + Pepsi.", 449, True, True),
        ],
    },
    {
        "slug": "dunkin-donuts",
        "name": "Dunkin' Donuts",
        "tagline": "Handcrafted glazed donuts, iced coffees & artisan bagels",
        "cuisine_tags": ["Donuts", "Desserts", "Coffee", "Bakery"],
        "logo_url": "/logos/dunkin.svg",
        "accent_color": "#FF671F",
        "rating": 4.4,
        "review_count": 3890,
        "delivery_time_mins": 21,
        "cost_for_two": 360,
        "locality": "Church Street",
        "city": "Bengaluru",
        "offer_text": "Buy 3 Get 1 Donut Free",
        "is_pure_veg": True,
        "is_featured": True,
        "items": [
            ("Choco Overdose Donut", "Signature Donuts", "Soft ring donut dipped in rich dark chocolate ganache & choco chips.", 119, True, True),
            ("Boston Creme Filled Donut", "Signature Donuts", "Fluffy shell piped with vanilla custard and dark chocolate icing.", 129, True, True),
            ("Strawberry Frosted Sprinkle Donut", "Signature Donuts", "Classic yeast ring topped with strawberry glaze and rainbow sprinkles.", 109, True, False),
            ("Lotus Biscoff Caramel Donut", "Signature Donuts", "Caramelized biscuit butter glaze topped with crunchy Biscoff crumble.", 149, True, True),
            ("Classic Glazed Donut", "Signature Donuts", "Light airy ring finished with warm vanilla sugar glaze.", 99, True, False),
            ("Box of 6 Assorted Donuts", "Donut Boxes", "Chef's curation of six freshly glazed and filled donuts.", 549, True, True),
            ("Hazelnut Iced Latte", "Coffee & Shakes", "Double-shot espresso shaken over ice with roasted hazelnut syrup.", 189, True, True),
            ("Dunkaccino Cold Brew", "Coffee & Shakes", "Velvety blend of cold brew coffee and dark hot chocolate.", 199, True, False),
            ("Smoked Paneer Cream Cheese Bagel", "Bagels & Sandwiches", "Toasted sesame bagel layered with herb cream cheese & grilled paneer.", 219, True, False),
            ("Donut & Cold Coffee Combo", "Combos", "Any 2 signature donuts paired with a tall Hazelnut Iced Latte.", 379, True, False),
        ],
    },
    {
        "slug": "popeyes",
        "name": "Popeyes",
        "tagline": "Louisiana Cajun fried chicken, bold sandwiches & buttermilk biscuits",
        "cuisine_tags": ["Fried Chicken", "Burgers", "American", "Fast Food"],
        "logo_url": "/logos/popeyes.svg",
        "accent_color": "#FF7500",
        "rating": 4.4,
        "review_count": 2940,
        "delivery_time_mins": 27,
        "cost_for_two": 460,
        "locality": "Indiranagar",
        "city": "Bengaluru",
        "offer_text": "Free Cajun Fries on ₹349+",
        "is_pure_veg": False,
        "is_featured": True,
        "items": [
            ("The Popeyes Classic Chicken Sandwich", "Chicken Sandwiches", "Buttermilk-battered crispy chicken breast on warm brioche bun with pickles.", 239, False, True),
            ("Spicy Cajun Chicken Sandwich", "Chicken Sandwiches", "Signature crispy fillet coated in bold Louisiana spicy mayo.", 249, False, True),
            ("Louisiana Veg Cajun Burger", "Chicken Sandwiches", "Crispy Cajun-spiced veg patty with caramelized onions & spicy slaw.", 179, True, False),
            ("Cajun Signature Chicken (4 Pcs)", "Louisiana Chicken", "12-hour marinated juicy chicken fried to shattering crispness.", 429, False, True),
            ("Sweet Chilli Wings (6 Pcs)", "Louisiana Chicken", "Crispy chicken wings glazed in sticky sweet-chilli garlic sauce.", 289, False, False),
            ("Boneless Chicken Tenders (5 Pcs)", "Louisiana Chicken", "Juicy chicken tenderloins served with Mardi Gras mustard dip.", 299, False, False),
            ("Cajun Seasoned Fries", "Sides & Biscuits", "Crispy golden fries dusted in signature Louisiana seasoning.", 129, True, True),
            ("Warm Buttermilk Biscuit (2 Pcs)", "Sides & Biscuits", "Flaky golden Southern biscuits served with wildflower honey.", 119, True, False),
            ("Cajun Soy Veg Rice Bowl", "Rice Bowls", "Spiced Cajun rice topped with crispy veg strips & garlic sauce.", 219, True, False),
            ("Popeyes Feast Box (4 Pc Chicken + Sandwich + Fries + Pepsi)", "Meal Combos", "Complete Louisiana feast box ideal for two.", 689, False, True),
        ],
    },
    {
        "slug": "haldirams",
        "name": "Haldiram's",
        "tagline": "Iconic Indian mithai, street chaat, chole bhature & pure-veg thalis",
        "cuisine_tags": ["North Indian", "Mithai", "Street Food", "Pure Veg"],
        "logo_url": "/logos/haldirams.svg",
        "accent_color": "#B31B1B",
        "rating": 4.5,
        "review_count": 15420,
        "delivery_time_mins": 26,
        "cost_for_two": 380,
        "locality": "Jayanagar",
        "city": "Bengaluru",
        "offer_text": "20% OFF up to ₹100",
        "is_pure_veg": True,
        "is_featured": True,
        "items": [
            ("Delhi Special Chole Bhature (2 Pcs)", "North Indian Specials", "Fluffy golden bhaturas served with Pindi chole, pickled chillies & onion.", 199, True, True),
            ("Haldiram's Maharaja Veg Thali", "Thalis", "Paneer butter masala, dal makhani, mix veg, jeera rice, 2 naans, raita & gulab jamun.", 349, True, True),
            ("Raj Kachori Chaat", "Street Chaat", "Crispy giant kachori stuffed with curd, chutneys, boondi, pomegranate & sev.", 159, True, True),
            ("Dahi Bhalla Papdi Chaat", "Street Chaat", "Soft lentil dumplings soaked in sweet-tangy yogurt and tamarind glaze.", 149, True, False),
            ("Pao Bhaji with Extra Butter", "Street Chaat", "Spiced mashed vegetable bhaji served with Amul-buttered soft pavs.", 179, True, False),
            ("Masala Dosa with Sambhar & Chutney", "South Indian", "Crisp golden rice crepe stuffed with spiced potato masala.", 169, True, False),
            ("Paneer Tikka Sandwich Grilled", "Snacks", "Smoky tandoori paneer & veggies grilled between multigrain bread.", 189, True, False),
            ("Kesar Rasmalai (2 Pcs)", "Indian Mithai", "Soft cottage cheese discs soaked in saffron-cardamom milk.", 139, True, True),
            ("Motichoor Ladoo Box (400g)", "Indian Mithai", "Fine golden boondi pearls fried in pure desi ghee & melon seeds.", 329, True, False),
            ("Kaju Katli Gift Pack (500g)", "Indian Mithai", "Classic diamond-cut cashew fudge topped with edible silver leaf.", 599, True, True),
            ("Kesar Badam Thandai (300 ml)", "Beverages", "Chilled almond-saffron milk spiced with rose petals and fennel.", 129, True, False),
        ],
    },
    {
        "slug": "subway",
        "name": "Subway",
        "tagline": "Freshly baked subs, crisp salads & protein-packed wraps",
        "cuisine_tags": ["Healthy", "Sandwiches", "Salads", "Fast Food"],
        "logo_url": "/logos/subway.svg",
        "accent_color": "#00543D",
        "rating": 4.3,
        "review_count": 7210,
        "delivery_time_mins": 22,
        "cost_for_two": 400,
        "locality": "MG Road",
        "city": "Bengaluru",
        "offer_text": "Flat ₹75 OFF on 2 Subs",
        "is_pure_veg": False,
        "is_featured": False,
        "items": [
            ("Paneer Tikka Sub (6 Inch)", "Veg Subs", "Tandoori spiced paneer cubes toasted on parmesan oregano bread.", 239, True, True),
            ("Veggie Delite Sub (6 Inch)", "Veg Subs", "Crisp lettuce, tomatoes, cucumbers, peppers & olives with sweet onion.", 189, True, False),
            ("Aloo Patty Sub (6 Inch)", "Veg Subs", "Warm spiced potato patty with crunchy greens and mint mayo.", 209, True, False),
            ("Roasted Chicken Strip Sub (6 Inch)", "Non-Veg Subs", "Tender oven-roasted chicken strips with chipotle southwest sauce.", 259, False, True),
            ("Chicken Teriyaki Sub (6 Inch)", "Non-Veg Subs", "Sweet-savory teriyaki glazed chicken strips on multigrain bread.", 269, False, True),
            ("Peri Peri Chicken Signature Wrap", "Wraps & Salads", "Spinach wrap filled with double peri-peri chicken & crisp veggies.", 279, False, False),
            ("Loaded Paneer Tikka Salad Bowl", "Wraps & Salads", "No-bread power salad loaded with grilled paneer & honey mustard.", 269, True, False),
            ("Double Chocolate Chip Cookie (2 Pcs)", "Cookies & Drinks", "Soft chewy chocolate cookies baked fresh daily.", 119, True, True),
            ("Footlong Sub + Cookie + Drink Combo", "Combos", "Any 12-inch signature sub with cookie and chilled beverage.", 529, True, False),
        ],
    },
    {
        "slug": "chaayos",
        "name": "Chaayos",
        "tagline": "Meri Wali Chai, bun maska, desi snacks & warm comfort bowls",
        "cuisine_tags": ["Tea", "Cafe", "Snacks", "North Indian"],
        "logo_url": "/logos/chaayos.svg",
        "accent_color": "#1E5631",
        "rating": 4.5,
        "review_count": 4650,
        "delivery_time_mins": 20,
        "cost_for_two": 320,
        "locality": "HSR Layout",
        "city": "Bengaluru",
        "offer_text": "Free Bun Maska on ₹249+",
        "is_pure_veg": False,
        "is_featured": False,
        "items": [
            ("Desi Chai Flask (Serves 2)", "Meri Wali Chai", "Hot insulated flask of ginger-cardamom chai delivered piping hot.", 189, True, True),
            ("Kulhad Adrak Chai", "Meri Wali Chai", "Freshly crushed ginger tea brewed with full-cream milk.", 119, True, True),
            ("Aam Papad & Kala Namak Iced Tea", "Iced Teas", "Tangy raw-mango spiced iced tea.", 149, True, False),
            ("Butter Bun Maska", "Chai Time Snacks", "Soft toasted sweet bun slathered with generous whipped butter.", 99, True, True),
            ("Punjabi Samosa Matar Chaat", "Chai Time Snacks", "Crisp samosas topped with spiced white peas, yogurt & chutneys.", 169, True, False),
            ("Loaded Keema Pav", "All Day Meals", "Spiced minced chicken keema served with buttered toasted pavs.", 249, False, True),
            ("Palak Patta Crisp Chaat", "Chai Time Snacks", "Crunchy battered spinach leaves drizzled with sweet curd & sev.", 179, True, False),
            ("Homestyle Rajma Rice Bowl", "All Day Meals", "Comforting kidney bean curry served over steamed basmati rice.", 229, True, False),
            ("Chai & Samosa Duo Combo", "Combos", "2 Desi Chais paired with 2 flaky samosas and mint chutney.", 299, True, True),
        ],
    },
    {
        "slug": "baskin-robbins",
        "name": "Baskin Robbins",
        "tagline": "31 iconic ice cream scoops, Belgian sundaes & celebration tubs",
        "cuisine_tags": ["Ice Cream", "Desserts", "Shakes", "Bakery"],
        "logo_url": "/logos/baskin-robbins.svg",
        "accent_color": "#F04E98",
        "rating": 4.6,
        "review_count": 5180,
        "delivery_time_mins": 19,
        "cost_for_two": 340,
        "locality": "Indiranagar",
        "city": "Bengaluru",
        "offer_text": "Flat 20% OFF on Family Tubs",
        "is_pure_veg": True,
        "is_featured": False,
        "items": [
            ("Mississippi Mud Double Scoop", "Classic Scoops", "Fudge ribbon chocolate ice cream packed with chocolate brownie chunks.", 189, True, True),
            ("Cotton Candy Double Scoop", "Classic Scoops", "Playful swirl of pink & purple cotton-candy flavored ice cream.", 179, True, False),
            ("Alphonso Mango Scoop", "Classic Scoops", "Creamy tropical ice cream made with real Ratnagiri Alphonso mangoes.", 119, True, False),
            ("Pralines 'n Cream Scoop", "Classic Scoops", "Vanilla ice cream with caramel swirl and roasted praline pecans.", 129, True, True),
            ("Hot Fudge Brownie Sundae", "Sundaes", "Warm walnut brownie crowned with vanilla ice cream & hot chocolate fudge.", 259, True, True),
            ("Belgian Bliss Thick Shake", "Thick Shakes", "Double-scoop Belgian chocolate ice cream spun into a rich shake.", 219, True, False),
            ("Mississippi Mud 700ml Family Tub", "Take-Home Tubs", "Shareable insulated tub packed with dry ice for safe delivery.", 569, True, True),
            ("Bavarian Chocolate 500ml Tub", "Take-Home Tubs", "Smooth dark chocolate ice cream studded with cashews.", 449, True, False),
        ],
    },
    {
        "slug": "behrouz-biryani",
        "name": "Behrouz Biryani",
        "tagline": "The Royal Biryani — aged basmati, saffron & slow-cooked dum",
        "cuisine_tags": ["Biryani", "Mughlai", "Kebabs", "Desserts"],
        "logo_url": "/logos/behrouz.svg",
        "accent_color": "#3B1024",
        "rating": 4.5,
        "review_count": 8840,
        "delivery_time_mins": 32,
        "cost_for_two": 560,
        "locality": "Whitefield",
        "city": "Bengaluru",
        "offer_text": "Free Gulab Jamun on ₹399+",
        "is_pure_veg": False,
        "is_featured": False,
        "items": [
            ("Dum Gosht (Mutton) Royal Biryani", "Royal Biryanis", "Succulent boneless mutton pieces cooked on dum with saffron basmati.", 499, False, True),
            ("Lazeez Bhuna Murgh Biryani", "Royal Biryanis", "Charred boneless chicken nestled in aromatic golden-spiced rice.", 389, False, True),
            ("Subz-E-Biryani (Veg Dum Biryani)", "Royal Biryanis", "Assorted vegetables & paneer cooked in 21 royal spices with mint raita.", 319, True, False),
            ("Zaikedaar Paneer Biryani", "Royal Biryanis", "Soft marinated paneer tikka layered with caramelized onions & saffron.", 349, True, True),
            ("Murgh Kefta (Chicken Meatballs)", "Royal Kebabs", "Juicy spiced chicken meatballs glazed with saffron-mint dip.", 249, False, False),
            ("Falafel-E-Khaas (6 Pcs)", "Royal Kebabs", "Crispy Middle-Eastern herb falafels served with creamy tahini dip.", 199, True, False),
            ("Shahi Tukda with Rabri", "Royal Desserts", "Saffron bread pudding soaked in cardamom milk and almonds.", 169, True, True),
            ("Daawat-E-Behrouz Feast for 2", "Royal Combos", "Choice of 2 Royal Biryanis, kebabs, mint raita and 2 gulab jamuns.", 699, False, True),
        ],
    },
]

NON_VEG_KEYWORDS = (
    "chicken",
    "murgh",
    "mutton",
    "gosht",
    "keema",
    "fish",
    "prawn",
    "egg",
    "lamb",
    "meat",
    "nonveg",
    "non-veg",
    "bacon",
    "pepperoni",
    "salami",
    "tuna",
    "seekh",
    "shawarma",
)

VEG_OVERRIDE_KEYWORDS = ("veg ", "veggie", "paneer", "falafel", "eggless", "plant")

CATEGORY_PRICE_RANGES = {
    "beverages": (99, 159),
    "sides": (99, 179),
    "crunchy value sides": (99, 169),
    "dips": (99, 139),
    "desserts": (109, 219),
    "roti & rice": (99, 189),
    "breads & rice": (99, 199),
    "all day breakfast & snacks": (129, 239),
    "quick bites": (119, 229),
    "paratha corner": (129, 249),
    "dal & sabzi": (179, 299),
    "veg curries": (199, 329),
    "nonveg curries": (249, 399),
    "indian starters": (189, 329),
    "kebabs & tikkas": (219, 369),
    "pita pocket sandwiches": (179, 289),
    "shawarmas": (179, 299),
    "guilt-free shawarmas": (189, 309),
    "homely khichdi bowls": (169, 279),
    "khichdi & flavoured rice": (169, 289),
    "homely rice meals": (189, 319),
    "rice meal bowls": (189, 319),
    "veg rice bowl meals": (189, 299),
    "nonveg rice bowl meals": (229, 359),
    "indian bowls": (219, 349),
    "continental bowls": (249, 389),
    "oriental bowls": (239, 369),
    "desi chinese bowls": (219, 339),
    "guilt free bowls": (229, 359),
    "parotta bowls": (209, 329),
    "chef's special": (259, 419),
    "mediterranean specials": (229, 379),
    "biryani": (249, 449),
    "hyderabadi biryani": (269, 489),
    "customize your biryani": (279, 499),
    "meal for one": (219, 349),
    "veg express meals": (199, 299),
    "non-veg express meals": (239, 369),
    "khichdi meals": (219, 339),
    "value meals": (229, 369),
    "combos": (279, 549),
    "saver combos": (299, 569),
    "big meal big saving": (349, 649),
    "award winning thali [make your own]": (299, 599),
}


def normalize_category(raw: str) -> str:
    cat = re.sub(r"\s+", " ", raw.strip()).rstrip("!")
    low = cat.lower()
    mapping = {
        "beverages": "Beverages",
        "desserts": "Desserts",
        "combos": "Combos",
        "saver combo": "Saver Combos",
        "saver combos": "Saver Combos",
        "mediterranean special": "Mediterranean Specials",
        "mediterranean specials": "Mediterranean Specials",
        "hyderabadi biryani": "Hyderabadi Biryani",
        "kebabs & tikkas": "Kebabs & Tikkas",
        "customize your biryani": "Customize Your Biryani",
        "homely khichdi bowls": "Homely Khichdi Bowls",
        "khichdi meals": "Khichdi Meals",
        "rice meal bowls": "Rice Meal Bowls",
    }
    return mapping.get(low, cat)


def infer_is_veg(title: str, category: str) -> bool:
    combined = f"{title} {category}".lower()
    if any(k in title.lower() for k in ("chicken", "mutton", "fish", "egg ", "egg,", "eggs", "prawn", "lamb", "keema")):
        return False
    if any(v in combined for v in VEG_OVERRIDE_KEYWORDS):
        return True
    if any(k in combined for k in NON_VEG_KEYWORDS):
        return False
    return True


def deterministic_price_inr(brand: str, title: str, category: str, is_veg: bool) -> int:
    low_cat = category.lower()
    low_title = title.lower()
    min_p, max_p = CATEGORY_PRICE_RANGES.get(low_cat, (179, 349))
    if "combo" in low_title or "platter" in low_title or "feast" in low_title or "family" in low_title:
        min_p = max(min_p, 269)
        max_p = min(699, max(max_p, 529))
    if not is_veg:
        min_p = min(649, min_p + 20)
        max_p = min(699, max_p + 40)

    digest = int(hashlib.sha256(f"{brand}:{title}".encode()).hexdigest()[:8], 16)
    span = max(1, (max_p - min_p) // 10)
    raw_price = min_p + (digest % (span + 1)) * 10
    # Clamp strictly between 99 and 699 and make realistic Indian menu ending in 9
    clamped = max(99, min(699, raw_price))
    price_ending_in_9 = ((clamped // 10) * 10) + 9
    if price_ending_in_9 > 699:
        price_ending_in_9 = 699
    if price_ending_in_9 < 99:
        price_ending_in_9 = 99
    return price_ending_in_9


def build_item_description(title: str, category: str, brand: str, is_veg: bool) -> str:
    diet = "100% Vegetarian" if is_veg else "Chef-crafted non-veg"
    return f"{diet} specialty from {brand} ({category}) — freshly prepared {title.lower()}."


def find_menu_excel_path() -> Path | None:
    candidates = [
        Path(__file__).resolve().parent.parent / "data" / "Menu.xlsx",
        Path(__file__).resolve().parent.parent.parent / "Menu" / "Menu.xlsx",
        Path("/app/data/Menu.xlsx"),
    ]
    for p in candidates:
        if p.exists():
            return p
    return None


def load_excel_menus() -> dict[str, list[dict]]:
    excel_path = find_menu_excel_path()
    if not excel_path:
        return {}

    wb = openpyxl.load_workbook(excel_path, read_only=True, data_only=True)
    ws = wb.active
    rows = ws.iter_rows(values_only=True)
    header = next(rows, None)
    if not header:
        return {}

    menus: dict[str, list[dict]] = {b: [] for b in EXCEL_BRAND_METADATA}
    seen_titles: set[tuple[str, str]] = set()

    for idx, row in enumerate(rows):
        if not row or len(row) < 3:
            continue
        title = str(row[0] or "").strip()
        raw_cat = str(row[1] or "").strip()
        brand = str(row[2] or "").strip()
        if not title or not brand or brand not in EXCEL_BRAND_METADATA:
            continue

        dedup_key = (brand, title.lower())
        if dedup_key in seen_titles:
            continue
        seen_titles.add(dedup_key)

        category = normalize_category(raw_cat or "Specials")
        is_veg = infer_is_veg(title, category)
        price = deterministic_price_inr(brand, title, category, is_veg)
        rating = round(4.0 + (hash(title) % 9) * 0.1, 1)
        is_bestseller = (len(menus[brand]) % 7 == 0)

        menus[brand].append(
            {
                "title": title,
                "category": category,
                "description": build_item_description(title, category, brand, is_veg),
                "price_inr": price,
                "is_veg": is_veg,
                "is_bestseller": is_bestseller,
                "rating": min(4.9, rating),
            }
        )
    wb.close()
    return menus


def seed_database(db: Session) -> None:
    existing_count = db.scalar(select(func.count(Restaurant.id))) or 0
    if existing_count == 0:
        excel_menus = load_excel_menus()
        for brand_name, meta in EXCEL_BRAND_METADATA.items():
            restaurant = Restaurant(
                slug=meta["slug"],
                name=brand_name,
                tagline=meta["tagline"],
                cuisine_tags=meta["cuisine_tags"],
                logo_url=meta["logo_url"],
                accent_color=meta["accent_color"],
                rating=meta["rating"],
                review_count=meta["review_count"],
                delivery_time_mins=meta["delivery_time_mins"],
                cost_for_two=meta["cost_for_two"],
                locality=meta["locality"],
                city=meta["city"],
                offer_text=meta["offer_text"],
                is_pure_veg=meta["is_pure_veg"],
                is_featured=meta["is_featured"],
                menu_source="excel",
            )
            db.add(restaurant)
            db.flush()

            for item in excel_menus.get(brand_name, []):
                db.add(MenuItem(restaurant_id=restaurant.id, **item))

        for entry in CURATED_RESTAURANTS:
            items = entry["items"]
            restaurant = Restaurant(
                slug=entry["slug"],
                name=entry["name"],
                tagline=entry["tagline"],
                cuisine_tags=entry["cuisine_tags"],
                logo_url=entry["logo_url"],
                accent_color=entry["accent_color"],
                rating=entry["rating"],
                review_count=entry["review_count"],
                delivery_time_mins=entry["delivery_time_mins"],
                cost_for_two=entry["cost_for_two"],
                locality=entry["locality"],
                city=entry["city"],
                offer_text=entry["offer_text"],
                is_pure_veg=entry["is_pure_veg"],
                is_featured=entry["is_featured"],
                menu_source="curated",
            )
            db.add(restaurant)
            db.flush()

            for idx, (title, category, desc, price_inr, is_veg, is_bestseller) in enumerate(items):
                bounded_price = max(99, min(699, int(price_inr)))
                db.add(
                    MenuItem(
                        restaurant_id=restaurant.id,
                        title=title,
                        category=category,
                        description=desc,
                        price_inr=bounded_price,
                        is_veg=is_veg,
                        is_bestseller=is_bestseller,
                        rating=round(4.1 + (idx % 8) * 0.1, 1),
                    )
                )
        db.commit()

    # Seed a demo user with historical delivered orders so past orders can be inspected immediately
    demo_email = "demo@tomato.in"
    demo_user = db.scalar(select(User).where(User.email == demo_email))
    if not demo_user:
        demo_user = User(
            full_name="Aarav Mehta",
            email=demo_email,
            phone="+91 98765 43210",
            password_hash=hash_password("Tomato@123"),
            default_address="Flat 402, Palm Grove Residency, 100 Feet Road, Indiranagar, Bengaluru 560038",
            city="Bengaluru",
        )
        db.add(demo_user)
        db.flush()

        now = datetime.now(timezone.utc)
        homely = db.scalar(select(Restaurant).where(Restaurant.slug == "homely"))
        dominos = db.scalar(select(Restaurant).where(Restaurant.slug == "dominos-pizza"))
        yum_biryani = db.scalar(select(Restaurant).where(Restaurant.slug == "yum-biryani-bowls"))

        sample_specs = [
            (homely, "TOM-104218", now - timedelta(days=2, hours=3), "RAZORPAY", "PAID", "pay_DemoHomely9921"),
            (dominos, "TOM-104359", now - timedelta(days=1, hours=1), "RAZORPAY", "PAID", "pay_DemoDominos8134"),
            (yum_biryani, "TOM-104512", now - timedelta(hours=5), "COD", "COD_DUE", None),
        ]

        for rest, order_num, placed_time, pay_method, pay_status, rzp_pay_id in sample_specs:
            if not rest:
                continue
            menu_items = db.scalars(
                select(MenuItem).where(MenuItem.restaurant_id == rest.id).limit(2)
            ).all()
            if not menu_items:
                continue
            subtotal = sum(it.price_inr for it in menu_items)
            delivery_fee = 0 if subtotal >= 299 else 29
            platform_fee = 6
            taxes = round(subtotal * 0.05)
            total = subtotal + delivery_fee + platform_fee + taxes
            delivered_time = placed_time + timedelta(minutes=5)

            order = Order(
                order_number=order_num,
                user_id=demo_user.id,
                restaurant_id=rest.id,
                status="DELIVERED",
                payment_method=pay_method,
                payment_status=pay_status,
                razorpay_order_id=f"order_{order_num}" if pay_method == "RAZORPAY" else None,
                razorpay_payment_id=rzp_pay_id,
                subtotal_inr=subtotal,
                delivery_fee_inr=delivery_fee,
                platform_fee_inr=platform_fee,
                taxes_inr=taxes,
                discount_inr=0,
                total_inr=total,
                delivery_address=demo_user.default_address,
                delivery_instructions="Leave at security desk if unreachable",
                rider_name="Ravi Kumar",
                rider_phone="+91 99001 44556",
                rider_vehicle="KA-03-JK-9102",
                placed_at=placed_time,
                estimated_delivery_at=delivered_time,
                delivered_at=delivered_time,
                created_at=placed_time,
            )
            db.add(order)
            db.flush()

            for it in menu_items:
                db.add(
                    OrderItem(
                        order_id=order.id,
                        menu_item_id=it.id,
                        title=it.title,
                        price_inr=it.price_inr,
                        quantity=1,
                        is_veg=it.is_veg,
                    )
                )

            db.add(
                Notification(
                    user_id=demo_user.id,
                    order_id=order.id,
                    title="Order Delivered!",
                    message=f"Your order {order.order_number} from {rest.name} has been delivered. Enjoy your meal!",
                    type="ORDER_DELIVERED",
                    is_read=True,
                    created_at=delivered_time,
                )
            )
        db.commit()
