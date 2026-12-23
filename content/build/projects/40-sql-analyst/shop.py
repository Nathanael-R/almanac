"""A small shop database, questions with correct queries, and a stand-in model."""
import sqlite3
def connect():
    db = sqlite3.connect(":memory:")
    db.executescript("""create table customers (id integer primary key, name text, city text);
create table orders (id integer primary key, customer_id integer references customers(id), day text, cents integer, status text);
insert into customers values (1,'Ada','Lagos'),(2,'Bayo','Lagos'),(3,'Chen','Oslo'),(4,'Dina','Lima');
insert into orders values (1,1,'2026-01-05',5000,'paid'),(2,1,'2026-02-11',2500,'refunded'),(3,2,'2026-02-14',12000,'paid'),(4,3,'2026-02-20',800,'paid'),(5,3,'2026-03-02',4200,'paid'),(6,4,'2026-03-09',9900,'refunded');""")
    return db
NOTES = {"orders.cents": "amount in cents, divide by 100", "orders.status": "paid or refunded, revenue counts paid only"}
GOLD = [("How many customers are in Lagos?", "select count(*) from customers where city = 'Lagos'"),
        ("What was our revenue in February?", "select sum(cents) / 100.0 from orders where status = 'paid' and day like '2026-02%'"),
        ("Who spent the most?", "select c.name from customers c join orders o on o.customer_id = c.id where o.status = 'paid' group by c.id order by sum(o.cents) desc limit 1"),
        ("List the cities", "select distinct city from customers")]
def model(question, schema):
    """Writes better SQL when the schema has notes."""
    noted = "paid only" in schema
    if "Lagos" in question: return "select count(id) from customers where city = 'Lagos'"
    if "February" in question: return "select sum(cents) / 100.0 from orders where day between '2026-02-01' and '2026-02-28'" + (" and status = 'paid'" if noted else "") if noted else "select sum(cents) from orders where day like '2026-02%'"
    if "most" in question: return "select name from customers join orders on customers.id = customer_id " + ("where status = 'paid' " if noted else "") + "group by customers.id order by sum(cents) desc limit 1"
    return "select city from customers group by city order by city desc"
