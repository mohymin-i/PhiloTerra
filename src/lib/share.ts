/** Share via the system sheet on phones, else copy the link. Returns a note for the user. */
export async function share(title: string, url: string): Promise<string> {
  try {
    if (navigator.share) {
      await navigator.share({ title, url })
      return ''
    }
    await navigator.clipboard.writeText(url)
    return 'Link copied'
  } catch (err) {
    // Closing the share sheet is not a failure.
    if (err instanceof DOMException && err.name === 'AbortError') return ''
    return `Couldn't share automatically; copy this link: ${url}`
  }
}
