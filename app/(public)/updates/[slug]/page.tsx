import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Markdown } from "@/components/site/markdown";
import { PageLoading } from "@/components/site/page-loading";
import { getPostBySlug } from "@/lib/data/public";
import { formatDate } from "@/lib/format";
import { safeImage } from "@/lib/urls";

export async function generateMetadata({
  params,
}: PageProps<"/updates/[slug]">): Promise<Metadata> {
  const post = await getPostBySlug((await params).slug);
  return post
    ? { title: post.title, description: post.excerpt || undefined }
    : { title: "Update not found" };
}

async function Post({ params }: Pick<PageProps<"/updates/[slug]">, "params">) {
  const post = await getPostBySlug((await params).slug);
  if (!post) notFound();
  const cover = safeImage(post.coverImage);

  return (
    <article className="wrap max-w-3xl! pt-14">
      <Link href="/updates" className="font-mono text-xs tracking-[0.15em] text-muted uppercase">
        ← All updates
      </Link>
      <p className="mt-8 font-mono text-[13px] tracking-[0.1em] text-yellow uppercase">
        <time dateTime={post.date.toISOString()}>{formatDate(post.date)}</time>
      </p>
      <h1 className="mt-2 font-display text-5xl leading-none uppercase sm:text-6xl">
        {post.title}
      </h1>
      {cover && (
        <Image
          src={cover}
          alt=""
          width={1200}
          height={630}
          preload
          className="mt-8 h-auto w-full rounded-2xl"
        />
      )}
      <Markdown className="mt-8 text-lg">{post.body}</Markdown>
    </article>
  );
}

export default function Page({ params }: PageProps<"/updates/[slug]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Post params={params} />
    </Suspense>
  );
}
