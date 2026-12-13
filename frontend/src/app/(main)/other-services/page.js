import Category from "@/components/Category/Category";

export const dynamic = "force-static";
export const revalidate = 86400;

export const metadata = {
  title: "অন্যান্য সার্ভিস (Other Services) | Quizard",
  description: "কুইজার্ডের সহযোগী বিনোদনমূলক ও শিক্ষামূলক সার্ভিসসমূহ। Explore Quizard Services.",
};

export default function CategoryPage() {
  return <Category />;
}

