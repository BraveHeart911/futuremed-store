import { Link } from "wouter";

export default function About() {
  return (
    <div className="container mx-auto px-4 py-16 max-w-4xl">
      <div className="text-center mb-16">
        <h1 className="text-4xl md:text-5xl font-bold mb-6 text-foreground">About Us</h1>
        <div className="inline-block px-6 py-2 bg-secondary rounded-full mb-8">
          <span className="text-xl font-semibold text-primary">شركة مستقبل الطب التجارية</span>
        </div>
        <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
          Future Med Company is a specialized supplier of medical laser equipment, spare parts, and consumables in Saudi Arabia.
        </p>
      </div>

      <div className="grid gap-12">
        <section className="prose prose-green max-w-none">
          <h2>Our Story</h2>
          <p>
            Established with a vision to elevate the standards of medical care in Saudi Arabia, Future Med Company has grown into a trusted partner for clinics and hospitals nationwide. We understand that in the medical field, reliability is not just a preference—it is an absolute necessity.
          </p>
          <p>
            Our expertise lies in supplying high-quality spare parts for laser machines, premium consumables, and DCD gas products. We bridge the gap between technical service teams and the critical components they need to keep medical facilities running smoothly.
          </p>
        </section>

        <section className="grid md:grid-cols-2 gap-8 mt-8">
          <div className="bg-secondary/30 p-8 rounded-2xl border border-border/50">
            <h3 className="text-xl font-bold mb-4 text-primary">Our Mission</h3>
            <p className="text-muted-foreground">
              To empower medical professionals with reliable, high-quality equipment and parts, ensuring uninterrupted patient care and optimal clinic operations across the Kingdom.
            </p>
          </div>
          <div className="bg-secondary/30 p-8 rounded-2xl border border-border/50">
            <h3 className="text-xl font-bold mb-4 text-primary">Our Commitment</h3>
            <p className="text-muted-foreground">
              We are committed to sourcing only the finest products from certified global manufacturers. Every item in our catalog meets stringent quality standards for medical applications.
            </p>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-2xl font-bold mb-6 text-center">Our Product Range</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              "Laser Machine Spare Parts",
              "Laser Consumables",
              "DCD Gas Products",
              "Handpieces & Accessories",
              "Filters & Tubes",
              "Cooling System Parts",
              "Maintenance Kits",
              "Safety Accessories",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3 p-4 border rounded-lg bg-card">
                <div className="w-2 h-2 rounded-full bg-primary" />
                <span className="font-medium text-sm">{item}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}