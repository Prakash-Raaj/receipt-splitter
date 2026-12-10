export type Bill = {
  id: string
  owner: string
  title: string | null
  image_path: string | null
  subtotal: number | null
  tax: number
  tip: number
  status: 'processing' | 'ready' | 'failed'
  error: string | null
  created_at: string
}

export type Item = {
  id: string
  bill_id: string
  name: string
  price: number
  qty: number
  created_at: string
}

export type Claim = {
  id: string
  item_id: string
  bill_id: string
  user_id: string
  display_name: string | null
  created_at: string
}

export type Message = {
  id: string
  bill_id: string
  user_id: string
  display_name: string | null
  body: string
  created_at: string
}
