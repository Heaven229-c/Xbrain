import stripe from 'stripe'

const stripeSecretKey = process.env.STRIPE_SECRET_KEY || 'sk_test_missing'
const Stripe = stripe(stripeSecretKey)

export default Stripe
