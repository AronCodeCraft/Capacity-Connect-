import { supabase } from './supabase';
import { uploadCourseFile } from './storage';
import type { ScormPackage } from './course';

/** Fetch SCORM packages for a course. */
export async function getScormPackagesForCourse(courseId: string): Promise<ScormPackage[]> {
  const { data, error } = await supabase
    .from('scorm_packages')
    .select('*')
    .eq('course_id', courseId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

/** Fetch a single SCORM package by ID. */
export async function getScormPackage(packageId: string): Promise<ScormPackage | null> {
  const { data, error } = await supabase
    .from('scorm_packages')
    .select('*')
    .eq('id', packageId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/** Upload a SCORM zip file and parse its manifest. */
export async function uploadAndParseScorm(
  courseId: string,
  file: File
): Promise<{ scormPackage: ScormPackage; manifest: Record<string, unknown> }> {
  // 1. Upload the zip to storage
  const path = await uploadCourseFile(courseId, 'scorm', file, 'scorm');

  // 2. Parse the manifest (imsmanifest.xml) from the zip
  // We need to read the file in the browser
  const manifest = await parseScormManifest(file);

  // Type-safe access to manifest properties
  const org = (manifest as Record<string, unknown>).organizations as Record<string, unknown> | undefined;
  const organization = org?.organization as Record<string, unknown> | undefined;

  // 3. Create the SCORM package record
  const { data, error } = await supabase
    .from('scorm_packages')
    .insert({
      course_id: courseId,
      title: (organization?.title as string) || file.name.replace(/\.zip$/i, ''),
      version: organization?.version as string | null,
      manifest,
      package_url: path,
      organization: organization?.identifier as string | null,
      masteryscore: organization?.masteryscore as number | null,
      total_time: organization?.totaltimelimit as string | null,
    })
    .select()
    .single();

  if (error) throw error;
  return { scormPackage: data, manifest };
}

/** Parse imsmanifest.xml from a SCORM zip file. */
async function parseScormManifest(file: File): Promise<Record<string, unknown>> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(file);

  const manifestFile = zip.file('imsmanifest.xml');
  if (!manifestFile) {
    throw new Error('imsmanifest.xml not found in SCORM package');
  }

  const xmlText = await manifestFile.async('text');
  return parseXmlToJson(xmlText);
}

/** Simple XML to JSON parser for SCORM manifest. */
function parseXmlToJson(xmlText: string): Record<string, unknown> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');

  const parseNode = (node: Node): unknown => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.trim();
      return text ?? '';
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const element = node as Element;
      const result: Record<string, unknown> = {};

      // Attributes
      if (element.attributes.length > 0) {
        for (const attr of element.attributes) {
          result[`@${attr.name}`] = attr.value;
        }
      }

      // Children
      const children: Record<string, unknown> = {};
      for (const child of element.childNodes) {
        const childResult = parseNode(child);
        const childName = child.nodeName;

        if (children[childName] === undefined) {
          children[childName] = childResult;
        } else if (Array.isArray(children[childName])) {
          (children[childName] as unknown[]).push(childResult);
        } else {
          children[childName] = [children[childName], childResult];
        }
      }

      // If only text content, return it directly
      if (Object.keys(children).length === 1 && children['#text'] !== undefined) {
        return children['#text'];
      }

      Object.assign(result, children);
      return result;
    }

    return null;
  };

  const result = parseNode(doc.documentElement);
  return (result as Record<string, unknown>) ?? {};
}

/** Import a SCORM package into a course (creates modules/quizzes). */
export async function importScormPackage(
  courseId: string,
  packageUrl: string,
  manifest: Record<string, unknown>
): Promise<{ scorm_package_id: string; modules_created: number }> {
  const { data, error } = await supabase.rpc('import_scorm_package', {
    p_course_id: courseId,
    p_package_url: packageUrl,
    p_manifest: manifest,
  });

  if (error) throw error;
  return data as { scorm_package_id: string; modules_created: number };
}

/** Delete a SCORM package. */
export async function deleteScormPackage(packageId: string): Promise<void> {
  const { error } = await supabase
    .from('scorm_packages')
    .delete()
    .eq('id', packageId);

  if (error) throw error;
}